const SnakeBoard = (() => {
  'use strict';
  const colors = [
    ['#8826c9','#ca62ff','#f0b2ff','Lila'],
    ['#ce5017','#ff892e','#ffd086','Orange'],
    ['#b9880e','#ffda32','#fff79a','Gelb'],
    ['#098578','#30e1b4','#b1ffe5','Mint'],
    ['#bf2656','#ff6086','#ffbdd0','Rosa']
  ];
  const symbols = [
    'M0 -12L10 0 0 12 -10 0Z',
    'M0 -11A11 11 0 1 1 0 11A11 11 0 1 1 0 -11',
    'M0 -13L12 9H-12Z',
    'M-10 -10H10V10H-10Z',
    'M0 -14L4 -5 14 -4 7 3 8 13 0 8 -8 13 -7 3 -14 -4 -4 -5Z'
  ].map(d => new Path2D(d));
  const pad = 24;
  let c;
  function rect(x,y,w,h,r,color) {
    c.fillStyle=color;
    c.beginPath(); c.roundRect(x,y,w,h,r); c.fill();
  }
  function dot(x,y,r,color) {
    c.fillStyle=color;
    c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill();
  }
  function gradient(y,h,...colors) {
    const g=c.createLinearGradient(0,y,0,y+h);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
  }
  function symbol(id,x,y,scale,color) {
    c.save(); c.translate(x,y); c.scale(scale,scale);
    c.fillStyle=color; c.fill(symbols[id]); c.restore();
  }

  function floor(level,point,width,height) {
    rect(0,0,width,height,35,gradient(0,height,'#6685d6','#415ca8','#435b9e'));
    const cells = [...level.map.join('')].flatMap((t,p)=>t==='.'?[p]:[]);
    const w=level.map[0].length;
    // Draw connected channels in successive layers to form the bevels.
    for(const [size,dy,color] of [[96,2,'#809be4'],[95,-1,'#213267'],[91,4,'#1c2854'],[88,8,'#2a3967']]) {
      for(const p of cells) {
        const [x,y]=point(p);
        rect(x-size/2,y+dy-size/2,size,size,18,color);
        for(const n of [p+1,p+w]) {
          if(!SnakePaths.adjacent(level,p,n)) continue;
          rect(x-size/2,y+dy-size/2,size+(n===p+1?100:0),size+(n===p+w?100:0),18,color);
        }
      }
    }
    for(const p of cells) {
      const [x,y]=point(p);
      rect(x-44,y-35,88,84,12,gradient(y-35,84,'#304478','#384d81'));
      dot(x,y+6,3,'#96acff3d');
    }
  }

  function hole(id,[x,y],active) {
    const [dark,mid,light]=colors[id];
    c.save(); c.translate(x,y+4);
    if(active) {
      c.shadowColor=mid; c.shadowBlur=15;
      dot(0,0,44,light);
      c.shadowBlur=0;
    }
    dot(0,3,41,'#152243');
    dot(0,0,40,gradient(-40,80,light,mid,dark));
    dot(0,0,31,dark);
    dot(0,2,30,gradient(-28,60,'#03071d','#151635'));
    symbol(id,0,2,1.34,mid);
    c.restore();
  }
  function head(id,[x,y],angle,active,scale) {
    const [dark,mid,light]=colors[id];
    c.save(); c.translate(x,y); c.scale(scale,scale);
    if(active) dot(0,0,46,'#fff');
    dot(0,5,41,dark);
    const g=c.createRadialGradient(-12,-19,1,0,2,45);
    g.addColorStop(0,light);g.addColorStop(.64,mid);g.addColorStop(1,dark);
    dot(0,0,42,g);
    c.rotate(angle);
    for(const s of [-1,1]) {
      dot(9,s*19+1,16,dark);
      dot(9,s*19,15,'#fff');
      dot(13,s*18,10,'#161432');
      dot(16,s*18-4,3.8,'#fff');
      dot(32,s*4,2.4,'#382146');
    }
    c.translate(-21,0);
    c.rotate(-angle);
    symbol(id,0,0,.84,'#281642c0');
    c.restore();
  }
  function mix(a,b,t) { return a.map((v,i)=>v+(b[i]-v)*t); }

  function snake(id,body,active,frame,tail) {
    const [dark,mid,light]=colors[id];
    let size=1;
    // Keep every bend in place while the two ends advance along the path.
    if(frame) {
      // Interpolate from the pulled end, then restore head-first drawing order.
      if(frame.tail) body.reverse();
      body.unshift(frame.target);
      const n=body.length-1;
      const distance=frame.exit ? frame.t*n : frame.t;
      const end=n-Math.floor(distance);
      if(end<1) return;
      body[end]=mix(body[end],body[end-1],distance%1);
      body.length=end+1;
      const front=frame.exit ? Math.min(1,distance) : frame.t;
      body[0]=mix(body[1],body[0],front);
      if(frame.tail) body.reverse();
      if(frame.exit) size=Math.max(0,1-distance);
    }
    const path=new Path2D();
    path.moveTo(...body[0]);
    for(let i=1;i<body.length-1;i++) {
      path.lineTo(...mix(body[i-1],body[i],.67));
      path.quadraticCurveTo(...body[i],...mix(body[i],body[i+1],.33));
    }
    path.lineTo(...body.at(-1));
    c.lineCap=c.lineJoin='round';
    for(const [w,dy,color] of [[74,9,'#0e133876'],[72,4,dark],[69,-1,mid],[49,-8,light+'47'],[20,-19,light+'44']]) {
      c.save(); c.translate(0,dy); c.lineWidth=w; c.strokeStyle=color; c.stroke(path); c.restore();
    }
    for(let i=1;i<body.length;i++) {
      const [x,y]=body[i];
      dot(x-10,y-12,10,light+'99');
      dot(x+10,y+6,7,dark+'4a');
      dot(x+13,y-12,5,light+'9a');
      const [a,b]=mix(body[i],body[i-1],.5);
      dot(a,b-5,8,light+'77');
    }
    const [[x,y],[u,v]]=body;
    if(!frame?.exit) {
      const [tx,ty]=body.at(-1);
      const selected=active && tail;
      c.beginPath();
      c.arc(tx,ty,selected ? 39 : 15,0,Math.PI*2);
      c.strokeStyle=selected ? '#fff' : '#fff9';
      c.lineWidth=selected ? 6 : 5;
      c.stroke();
    }
    head(id,body[0],Math.atan2(y-v,x-u),active && !tail,size);
  }

  class Board {
    constructor(canvas,level) {
      this.canvas=canvas;
      const w=level.map[0].length, h=level.map.length;
      const width=w*100+2*pad, height=h*100+2*pad;
      this.point=p=>[pad+50+p%w*100,pad+50+Math.floor(p/w)*100];
      this.position=event=>{
        const r=canvas.getBoundingClientRect();
        return [((event.clientX-r.left)*width/r.width-pad)/100,
                ((event.clientY-r.top)*height/r.height-pad)/100];
      };
      this.base=document.createElement('canvas');
      canvas.width=this.base.width=width*2;
      canvas.height=this.base.height=height*2;
      c=this.base.getContext('2d');
      c.scale(2,2);
      floor(level,this.point,width,height);
      this.ctx=canvas.getContext('2d');
      this.ctx.scale(2,2);
    }
    draw(game,active,tip=null,frame=null,tail=false) {
      c=this.ctx;
      c.drawImage(this.base,0,0,this.canvas.width/2,this.canvas.height/2);
      const snakes=game.snakes;
      game.level.goals.forEach((p,i)=>{
        if(snakes[i].length || (frame?.id===i && frame.exit)) hole(i,this.point(p),active===i);
      });
      snakes.forEach((body,i)=>{
        if(frame?.id===i) snake(i,frame.body.map(this.point),active===i,frame,tail);
        else if(body.length) snake(i,body.map(this.point),active===i,null,tail);
      });
      if(tip) {
        const [x,y]=this.point(tip.target);
        const [u,v]=this.point(snakes[tip.id].at(tip.tail ? -1 : 0));
        c.save(); c.translate((x+u)/2,(y+v)/2); c.rotate(Math.atan2(y-v,x-u));
        c.shadowBlur=5;c.shadowColor='#080c22';c.fillStyle='white';
        c.fill(new Path2D('M-12 -6H4V-17L23 0 4 17V6H-12Z')); c.restore();
      }
    }
  }
  return { Board, names:colors.map(color=>color[3]) };
})();
