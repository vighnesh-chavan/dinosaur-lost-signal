#!/bin/sh
# With SOFT=1 (no graphics card, as on GitHub) only every 100th frame is really painted; what is checked is the same.
# Plays the built game in headless Chrome over several restarts and checks that what is drawn is what can hit you.
cd "$(dirname "$0")/.." || exit 1
check='(async()=>{const bad=[],P=game.picture,draw=P.render;let k=0;if('${SOFT:-0}')P.render=()=>{if(k++%100===0)draw()};for(let run=0;run<5;run++){game.on.home();game.on.play();for(let n=0;n<1500&&game.G.alive;n++){game.frame(1/60);if(n%15)continue;const d=new Map(game.drawn().map(o=>[o.id,o]));for(const i of game.G.course.items){const z=game.G.dist-i.s;if(i.taken||z<-150||z>2)continue;const o=d.get(i.id);if(!o||!o.visible||o.kind!==i.kind||Math.abs(o.z-z)>1)bad.push([run,i.kind,o&&o.kind])}}}if(bad.length)console.error("MISMATCH",JSON.stringify(bad.slice(0,5)));return {runs:5,mismatches:bad.length}})()'
node test/shoot.mjs "lost-signal.html?auto=1" shots/check wait:300 "js:$check"
