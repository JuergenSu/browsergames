<?php
declare(strict_types=1);

// All mutations and the caller's private view are built under the same file lock.
const SHIPS = [5,4,4,3,3,3,2,2,2,2];
const INVITE_SECONDS = 45;
const RECONNECT_SECONDS = 90;

function nearCell(int $p, int $q): bool {
    return abs($p%10 - $q%10) <= 1 && abs(intdiv($p,10) - intdiv($q,10)) <= 1;
}

function makeBoard(mixed $fleet): array {
    $error = new InvalidArgumentException('Ungültige Aufstellung. Prüfe Abstände und Schiffslängen.');
    if (!is_array($fleet) || !array_is_list($fleet) || count($fleet)!==count(SHIPS)) throw $error;
    $used = [];
    foreach ($fleet as $i=>$ship) {
        if (!is_array($ship) || !array_is_list($ship) || count($ship)!==SHIPS[$i]) throw $error;
        foreach ($ship as $p) {
            if (!is_int($p) || $p<0 || $p>=100) throw $error;
            foreach ($used as $q) if (nearCell($p,$q)) throw $error;
        }
        $step = $ship[1]-$ship[0];
        if (!in_array($step,[1,10],true) || ($step===1 && $ship[0]%10+count($ship)>10)) throw $error;
        foreach ($ship as $k=>$p) if ($p!==$ship[0]+$k*$step) throw $error;
        array_push($used,...$ship);
    }
    return ['fleet'=>$fleet,'marks'=>array_fill(0,100,''),'remaining'=>SHIPS,'shots'=>0,'last'=>null];
}

function fireAt(array &$board, mixed $p): string {
    if (!is_int($p) || ($board['marks'][$p]??null)!=='') throw new InvalidArgumentException('Wähle ein freies Feld.');
    $board['shots']++;
    $board['last']=$p;
    $marks=&$board['marks'];
    foreach ($board['fleet'] as $ship) {
        if (!in_array($p,$ship,true)) continue;
        $marks[$p]='hit';
        $sunk=true;
        foreach ($ship as $q) if ($marks[$q]!=='hit') $sunk=false;
        if ($sunk) {
            array_splice($board['remaining'],array_search(count($ship),$board['remaining'],true),1);
            foreach ($ship as $q) $marks[$q]='sunk';
        }
        foreach ($marks as $q=>$mark) {
            if ($mark!=='') continue;
            if ($sunk) {
                foreach ($ship as $r) if (nearCell($q,$r)) $marks[$q]='clear';
            } elseif (nearCell($p,$q) && $p%10!==$q%10 && intdiv($p,10)!==intdiv($q,10)) {
                $marks[$q]='clear';
            }
        }
        return $marks[$p];
    }
    return $marks[$p]='miss';
}

function closeRoom(array &$state, string $room, string $notice): void {
    foreach ($state['rooms'][$room]['members'] as $member) {
        $state['players'][$member]['room']=null;
        $state['players'][$member]['notice']=$notice;
    }
    unset($state['rooms'][$room]);
}

function removePlayer(array &$state, string $id, string $reason): void {
    $player=$state['players'][$id];
    if ($player['room']) closeRoom($state,$player['room'],$player['name'].$reason);
    unset($state['players'][$id]);
}

function cleanup(array &$state, int $now): void {
    foreach ($state['players'] as $id=>$player) {
        $ttl=$player['room'] || isset($player['result']) ? RECONNECT_SECONDS : 30;
        if ($now-$player['seen'] >= $ttl) removePlayer($state,$id,' ist nicht mehr verbunden.');
    }
    foreach ($state['rooms'] as $room=>$game) {
        if ($game['phase']==='invite' && $game['expires']<=$now) closeRoom($state,$room,'Die Einladung ist abgelaufen.');
    }
}

function battleView(array $game, string $id, string $other): array {
    $enemy=$game['boards'][$other];
    if (!isset($game['winner'])) {
        $enemy['fleet']=array_values(array_filter($enemy['fleet'],static fn($ship)=>$enemy['marks'][$ship[0]]==='sunk'));
    }
    return ['own'=>$game['boards'][$id],'enemy'=>$enemy,'myTurn'=>$game['turn']===$id,
        'lastByMe'=>isset($game['last']) ? $game['last']===$id : null,
        'won'=>isset($game['winner']) ? $game['winner']===$id : null];
}

function viewFor(array $state, string $id, int $now): array {
    $me=$state['players'][$id];
    $view=['name'=>$me['name']];
    if (isset($me['result'])) return $view+$me['result'];
    if (!$me['room']) {
        $roster=[];
        foreach ($state['players'] as $key=>$user) {
            if ($key===$id || $now-$user['seen']>=30) continue;
            $roster[]=['id'=>$key,'name'=>$user['name'],'busy'=>!!$user['room'] || isset($user['result'])];
        }
        return $view+['phase'=>'lobby','players'=>$roster,'notice'=>$me['notice']];
    }
    $game=$state['rooms'][$me['room']];
    [$a,$b]=$game['members'];
    $other=$id===$a ? $b : $a;
    $view+=['phase'=>$game['phase'],'room'=>$me['room'],'opponent'=>$state['players'][$other]['name']];
    if ($game['phase']==='invite') return $view+['incoming'=>$id===$b,'seconds'=>$game['expires']-$now];
    if ($game['phase']==='setup') return $view+['fleet'=>$game['boards'][$id]['fleet']??null,'otherReady'=>isset($game['boards'][$other])];
    return $view+battleView($game,$id,$other);
}

function handle(array &$state, array $in, int $now): array {
    cleanup($state,$now);
    $players=&$state['players'];
    $rooms=&$state['rooms'];
    $action=$in['action']??'';
    if ($action==='join') {
        $name=$in['name']??null;
        if (!is_string($name) || trim($name)==='' || strlen($name)>120 || preg_match_all('/./us',trim($name))>30
            || preg_match('/[\x00-\x1f\x7f]/u',$name)) throw new InvalidArgumentException('Bitte einen Namen mit 1–30 Zeichen eingeben.');
        $name=trim($name);
        foreach ($players as $user) {
            if (strcasecmp($user['name'],$name)===0) throw new InvalidArgumentException('Dieser Name ist bereits vergeben.');
        }
        if (count($players)>=100) throw new InvalidArgumentException('Die Lobby ist voll. Versuche es später erneut.');
        $token=bin2hex(random_bytes(24));
        $id=hash('sha256',$token);
        $players[$id]=['name'=>$name,'room'=>null,'seen'=>$now,'notice'=>''];
        return ['token'=>$token]+viewFor($state,$id,$now);
    }
    $token=$in['token']??'';
    if (!is_string($token) || !isset($players[$id=hash('sha256',$token)])) return ['status'=>410,'error'=>'Sitzung abgelaufen. Bitte erneut beitreten.'];
    $me=&$players[$id];
    $me['seen']=$now;
    $room=$me['room'];
    if ($action==='leave') {
        removePlayer($state,$id,' hat die Lobby verlassen.');
        return ['phase'=>'left'];
    }
    if ($action==='poll') return viewFor($state,$id,$now);
    if ($action==='back' && isset($me['result'])) {
        unset($me['result']);
        $me['notice']='';
    } elseif ($action==='invite' && !$room && !isset($me['result'])) {
        $other=$in['to']??null;
        if (!is_string($other) || $id===$other || !isset($players[$other]) || $players[$other]['room']
            || isset($players[$other]['result']) || $now-$players[$other]['seen']>=30) {
            throw new InvalidArgumentException('Dieser Spieler ist gerade nicht verfügbar.');
        }
        $room=bin2hex(random_bytes(12));
        $rooms[$room]=['members'=>[$id,$other],'phase'=>'invite','expires'=>$now+INVITE_SECONDS,'boards'=>[]];
        $me['room']=$players[$other]['room']=$room;
    } elseif ($room && ($in['room']??null)===$room) {
        $game=&$rooms[$room];
        [$a,$b]=$game['members'];
        $other=$id===$a ? $b : $a;
        $phase=$game['phase'];
        if ($action==='cancel' && $phase==='invite') {
            closeRoom($state,$room,$me['name'].($id===$a?' hat die Einladung zurückgezogen.':' hat die Einladung abgelehnt.'));
        } elseif ($action==='accept' && $phase==='invite' && $id===$b) {
            $game['phase']='setup';
        } elseif ($action==='ready' && $phase==='setup' && !isset($game['boards'][$id])) {
            $game['boards'][$id]=makeBoard($in['fleet']??null);
            if (isset($game['boards'][$other])) {
                $game['phase']='battle';
                $game['turn']=$game['members'][random_int(0,1)];
            }
        } elseif ($action==='shoot' && $phase==='battle' && $game['turn']===$id) {
            $result=fireAt($game['boards'][$other],$in['p']??null);
            $game['last']=$id;
            if ($result==='miss') $game['turn']=$other;
            if (!$game['boards'][$other]['remaining']) {
                $game['winner']=$id;
                // Keep both results independently until each player returns to the lobby.
                foreach ([[$a,$b],[$b,$a]] as [$who,$rival]) {
                    $players[$who]['result']=['phase'=>'finished','opponent'=>$players[$rival]['name']]+battleView($game,$who,$rival);
                    $players[$who]['room']=null;
                }
                unset($rooms[$room]);
            }
        } elseif ($action==='quit' && $phase!=='invite') {
            closeRoom($state,$room,$me['name'].' hat die Partie beendet.');
        } else throw new InvalidArgumentException('Diese Aktion ist gerade nicht möglich.');
    } else throw new InvalidArgumentException('Die Lobby hat sich geändert. Bitte erneut auswählen.');
    return viewFor($state,$id,$now);
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
function respond(int $status, array $body): never {
    http_response_code($status);
    echo json_encode($body,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
    exit;
}
if (($_SERVER['REQUEST_METHOD']??'')!=='POST') respond(405,['error'=>'POST erwartet.']);
if (($_SERVER['HTTP_SEC_FETCH_SITE']??'')==='cross-site') respond(403,['error'=>'Fremde Herkunft.']);
if (strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE']??'')[0]))!=='application/json') respond(415,['error'=>'JSON erwartet.']);
$lock=null;
$temp=null;
try {
    $body=file_get_contents('php://input',false,null,0,4097);
    if ($body===false || strlen($body)>4096) respond(413,['error'=>'Anfrage zu groß.']);
    $input=json_decode($body,true,16);
    if (!is_array($input)) respond(400,['error'=>'Ungültige Anfrage.']);
    $dir=getenv('SCHIFFE_DATA_DIR') ?: dirname(__DIR__).'/data/schiffe-versenken';
    if (!is_dir($dir) && !@mkdir($dir,0770,true) && !is_dir($dir)) throw new RuntimeException();
    $lock=@fopen($dir.'/room.lock','c');
    if (!$lock || !flock($lock,LOCK_EX)) throw new RuntimeException();
    $file=$dir.'/room.php';
    // Guard the state also on PHP hosts that ignore the data directory's .htaccess.
    $guard="<?php exit; ?>\n";
    $state=['players'=>[],'rooms'=>[]];
    if (is_file($file)) {
        $stored=(string)file_get_contents($file);
        if (!str_starts_with($stored,$guard)) throw new RuntimeException();
        $state=json_decode(substr($stored,strlen($guard)),true,32,JSON_THROW_ON_ERROR);
        if (!isset($state['players'],$state['rooms'])) throw new RuntimeException();
    }
    $reply=handle($state,$input,time());
    $data=$guard.json_encode($state,JSON_THROW_ON_ERROR|JSON_HEX_TAG);
    $temp=tempnam($dir,'ships-');
    if (!$temp || file_put_contents($temp,$data)!==strlen($data) || !rename($temp,$file)) throw new RuntimeException();
    $temp=null;
    $status=$reply['status']??200;
} catch (InvalidArgumentException $e) {
    $status=409;
    $reply=['error'=>$e->getMessage()];
} catch (Throwable $e) {
    $status=503;
    $reply=['error'=>'Lobby nicht erreichbar. Bitte den PHP-Webspace und die Schreibrechte prüfen.'];
} finally {
    if ($temp && file_exists($temp)) @unlink($temp);
    if ($lock) fclose($lock);
}
respond($status,$reply);
