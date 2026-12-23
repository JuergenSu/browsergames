(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.Wordle=api;})(globalThis,()=>{
  'use strict';
  const LENGTH=5,ATTEMPTS=6;
  // Check BEFORE uppercasing: Unicode uppercasing would turn ß into SS.
  const normalize=word=>typeof word==='string'&&/^[a-zA-Z]{5}$/.test(word)?word.toUpperCase():null;
  function evaluate(answer,guess){
    answer=normalize(answer);guess=normalize(guess);
    if(!answer||!guess)throw new TypeError('Exactly five ASCII letters required');
    const marks=Array(LENGTH).fill('absent'),remaining={};
    for(let i=0;i<LENGTH;i++)if(answer[i]===guess[i])marks[i]='correct';else remaining[answer[i]]=(remaining[answer[i]]||0)+1;
    for(let i=0;i<LENGTH;i++)if(marks[i]!=='correct'&&remaining[guess[i]]>0){marks[i]='present';remaining[guess[i]]--;}
    return marks;
  }
  function chooseWord(words,previous='',rng=Math.random){
    if(!Array.isArray(words)||!words.length)throw new TypeError('Missing solution words');
    const skip=words.length>1?words.indexOf(previous):-1,count=words.length-(skip>=0?1:0),random=rng();
    if(!(random>=0&&random<1))throw new RangeError('Random number out of bounds');
    let index=Math.floor(random*count);if(skip>=0&&index>=skip)index++;
    return words[index];
  }
  class Round{
    constructor(answer,allowed){
      this.answer=normalize(answer);this.allowed=allowed instanceof Set?allowed:new Set(allowed);
      if(!this.answer||!this.allowed.has(this.answer))throw new TypeError('Solution must be an allowed word');
      this.guesses=[];this.over=false;this.won=false;
    }
    submit(raw){
      if(this.over)return {error:'finished'};
      const word=normalize(raw);if(!word)return {error:'length'};
      if(!this.allowed.has(word))return {error:'unknown'};
      const marks=evaluate(this.answer,word);this.guesses.push({word,marks});
      this.won=word===this.answer;this.over=this.won||this.guesses.length===ATTEMPTS;
      return {word,marks,won:this.won,over:this.over,attempt:this.guesses.length};
    }
  }
  function keyStates(guesses){
    const states={},ranks={absent:1,present:2,correct:3};
    for(const {word,marks} of guesses)for(let i=0;i<LENGTH;i++)if((ranks[marks[i]]||0)>(ranks[states[word[i]]]||0))states[word[i]]=marks[i];
    return states;
  }
  function emptyStats(){return {played:0,won:0,streak:0,bestStreak:0,distribution:Array(ATTEMPTS).fill(0)};}
  function readStats(raw){
    try{
      const value=typeof raw==='string'?JSON.parse(raw):raw;
      const integer=n=>Number.isSafeInteger(n)&&n>=0;
      if(!value||!['played','won','streak','bestStreak'].every(k=>integer(value[k]))||!Array.isArray(value.distribution)||value.distribution.length!==ATTEMPTS||!value.distribution.every(integer)||value.won>value.played||value.streak>value.bestStreak||value.bestStreak>value.won||value.distribution.reduce((a,b)=>a+b,0)!==value.won)return emptyStats();
      return {played:value.played,won:value.won,streak:value.streak,bestStreak:value.bestStreak,distribution:value.distribution.slice()};
    }catch{return emptyStats();}
  }
  function record(stats,won,attempts){
    if(!Number.isInteger(attempts)||attempts<1||attempts>ATTEMPTS)throw new RangeError('Invalid attempt count');
    const result=readStats(stats);result.played++;
    if(won){result.won++;result.streak++;result.bestStreak=Math.max(result.bestStreak,result.streak);result.distribution[attempts-1]++;}else result.streak=0;
    return result;
  }
  return {LENGTH,ATTEMPTS,normalize,evaluate,chooseWord,Round,keyStates,emptyStats,readStats,record};
});
