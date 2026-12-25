#!/bin/sh
# Real frame times at Retina scale: 2.5 s inside each era, then across each rift. Usage: sh test/fps.sh
cd "$(dirname "$0")/.." || exit 1
m='(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));const run=async ms=>{const a=[];let l=await new Promise(requestAnimationFrame);const t=l;while(l-t<ms){const n=await new Promise(requestAnimationFrame);a.push(n-l);l=n}a.sort((x,y)=>x-y);return {fps:Math.round(a.length/((l-t)/1000)),p95:Math.round(a[a.length*.95|0]),worst:Math.round(a.at(-1))}};const out=[];const to=d=>{let n=0;while(n++<9000&&game.G.alive&&game.G.dist<d)game.G.power.shield=1,game.simulate(1/60)};for(let e=0;e<7;e++){to(e*600+260);await wait(500);const mid=await run(2000);const id=game.era.id;to(e*600+555);await wait(150);const jump=await run(2200);out.push(id.padEnd(9)+" mid "+JSON.stringify(mid)+"  rift "+JSON.stringify(jump)+" -> "+game.era.id)}out.push("ratio "+game.ratio+" alive "+game.G.alive);return out.join("\n")})()'
DPR=2 W=${W:-1728} H=${H:-1117} node test/shoot.mjs "lost-signal.html?auto=1&seed=4" shots/check key:Enter wait:1500 "js:$m" | sed 's/\\n/\
/g; s/\\"/"/g'
