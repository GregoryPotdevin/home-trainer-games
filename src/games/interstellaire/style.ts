/* Styles du jeu, isolés dans un shadow root. Unités de conteneur : tout suit la taille du jeu, pas celle de la fenêtre. */
export const CSS = `
:host{display:block;position:absolute;inset:0}
*{box-sizing:border-box;min-width:0;margin:0}
.jeu{--nuit:#061416;--os:#f3e8d2;--encre:#132326;--feu:#ff5b38;--menthe:#7be0cd;--froid:#8fc4ff;--sable:#f2b872;--dim:#b4c6bf;--z:var(--menthe);--haut:56px;--bas:0px;--basc:0px;--nav:54px;--cote:clamp(172px,calc((100cqw - 440px)/2 - 24px),340px);
position:absolute;inset:0;overflow:hidden;container-type:size;background:var(--nuit);color:var(--os);font:500 16px/1.4 Saira,"Segoe UI",system-ui,sans-serif;-webkit-tap-highlight-color:transparent;user-select:none}
.espace,.voile{position:absolute;inset:0;width:100%;height:100%;display:block}
.voile{background:#fff;opacity:0;pointer-events:none}
h1,h2,h3{font-stretch:75%;font-weight:800;line-height:1.02;text-wrap:balance}
button,input,textarea{font:inherit;color:inherit}
button{border:0;background:none;padding:0;cursor:pointer;touch-action:manipulation}
button:focus-visible,input:focus-visible,textarea:focus-visible{outline:3px solid var(--menthe);outline-offset:3px}
.aller{background:var(--feu);color:#230a03;font-weight:800;font-stretch:80%;font-size:21px;min-height:54px;padding:6px 22px;clip-path:polygon(0 0,calc(100% - 16px) 0,100% 50%,calc(100% - 16px) 100%,0 100%)}
.aller:disabled{background:#8b8672;color:#1f2a29;cursor:not-allowed}
.lien{min-height:44px;font-weight:700;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:5px}
section{position:absolute;inset:0;display:none}
.jeu[data-ecran=carte] .carte,.jeu[data-ecran=vaisseau] .vaisseau,.jeu[data-ecran=carnet] .carnet,.jeu[data-ecran=vol] .vol,.jeu[data-ecran=arrivee] .arrivee{display:block}
.res{display:inline-flex;align-items:center;gap:5px;font-weight:750;font-variant-numeric:tabular-nums;white-space:nowrap}.res svg{width:1.15em;height:1.15em;flex:none}

/* navigation : trois mots, un trait de comète sous l'écran courant */
.nav{position:absolute;left:18px;bottom:calc(var(--basc) + 4px);display:flex;gap:24px;z-index:4;text-shadow:0 1px 8px #04100f}
.nav button{min-height:46px;font-weight:800;font-stretch:80%;font-size:20px;color:var(--dim);position:relative}
.nav [aria-current]{color:var(--os)}
.nav [aria-current]::after{content:"";position:absolute;left:0;right:-14px;bottom:5px;height:4px;border-radius:4px;background:linear-gradient(90deg,#ff5b3800,var(--feu))}
.jeu:is([data-ecran=vol],[data-ecran=arrivee]) .nav{display:none}

/* carte */
.galaxie{position:absolute;inset:0;width:100%;height:100%}
.points button{position:absolute;transform:translate(-50%,-50%);text-align:center;line-height:1.1;text-shadow:0 1px 6px #04100f,0 0 3px #04100f}
.sec{padding:6px 8px;min-height:48px;white-space:nowrap}.sec b{display:block;font-size:19px;font-stretch:78%;font-weight:800}.sec span{font-size:14px;color:var(--sable);font-weight:700}
.sec.non,.sec.non span{color:var(--dim)}.sec.ici b{text-decoration:underline;text-decoration-color:var(--feu);text-decoration-thickness:4px;text-underline-offset:4px}
.pl{width:104px;display:grid;justify-items:center}.pl img{width:62px;height:62px;object-fit:contain}.pl.anx img{width:86px;height:86px;margin:-12px}
.pl b{font-size:21px;font-stretch:78%;font-weight:800}.pl span{font-size:13px;font-weight:650}.pl.non{opacity:.5}
.pl.sel::before{content:"";position:absolute;top:-4px;width:70px;height:70px;border:3px solid var(--feu);border-radius:50%}
.pl .bal{color:var(--sable)}.pl .ano{color:var(--menthe)}
.cartouche{position:absolute;left:18px;top:14px;width:var(--cote);display:grid;gap:4px;justify-items:start;text-shadow:0 1px 8px #04100f}
.cartouche .pct{font-size:clamp(46px,13cqh,96px);line-height:.88;font-weight:800;font-stretch:72%}.cartouche p{font-size:15px;line-height:1.3}
.cartouche h2{font-size:clamp(28px,8cqh,52px)}
.stock{position:absolute;right:18px;top:14px;display:grid;justify-items:end;gap:3px;font-size:17px;text-shadow:0 1px 8px #04100f}
.jeu:is([data-ecran=vol],[data-ecran=arrivee],[data-ecran=carnet],[data-billet]) .stock{display:none}

/* billet d'embarquement */
.billet{position:absolute;right:16px;top:12px;bottom:calc(var(--basc) + 10px);width:calc(var(--cote) + 8px);overflow:auto;scrollbar-width:none;display:none}
.billet.on{display:flex}
.papier{position:relative;margin:auto 0;width:100%;background:var(--os);color:var(--encre);border-radius:8px;mask:radial-gradient(circle 11px at 0 86px,#0000 96%,#000),radial-gradient(circle 11px at 100% 86px,#0000 96%,#000);mask-composite:intersect}
.souche{height:86px;padding:8px 48px 8px 20px;display:flex;align-items:center;gap:12px;border-bottom:3px dotted #13232659}
.souche img{width:74px;height:74px;object-fit:contain;flex:none;margin:-2px 0 -2px -8px}.souche h2{font-size:30px}.souche div div{font-size:14px;font-weight:600;line-height:1.2}
.corps{padding:14px 20px 18px;display:grid;gap:10px}
.trajet{display:grid;gap:4px}.trajet b{font-size:50px;font-weight:800;font-stretch:72%;line-height:.9;white-space:nowrap}.trajet span{font-size:15px;font-weight:650;line-height:1.25}
.barres{height:46px;width:100%;display:block}
.note{font-size:14px;line-height:1.35}.itin{display:flex;justify-content:space-between;gap:8px}.itin button{min-height:44px;font-weight:750;font-size:16px;color:#46595a}.itin [aria-pressed=true]{color:var(--encre);box-shadow:inset 0 -4px var(--feu)}
.papier .aller{width:100%}
.fermer{position:absolute;right:0;top:0;width:48px;height:48px;font-size:26px;font-weight:700;color:var(--encre)}

/* hangar */
.mods{position:absolute;left:18px;top:14px;display:grid;justify-items:start}
.mods button{min-height:46px;display:flex;align-items:center;gap:10px;font-size:22px;font-weight:800;font-stretch:78%;color:var(--dim);text-shadow:0 1px 8px #04100f}
.mods [aria-pressed=true]{color:var(--os);font-size:29px}
.niv{display:inline-flex;gap:4px}.niv i{width:15px;height:7px;transform:skewX(-24deg);background:#ffffff2e}.niv i.on{background:var(--feu)}
.detail{position:absolute;right:18px;bottom:calc(var(--basc) + 12px);width:var(--cote);display:grid;gap:8px;justify-items:start;text-shadow:0 1px 8px #04100f,0 0 3px #04100f}
.detail h2{font-size:32px}.detail p{font-size:16px;line-height:1.32}.detail .prix{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:18px}.prix .manque{color:#ff9d84}

/* carnet */
.carnet{overflow:auto;scrollbar-width:none;padding:0 max(18px,5cqw) calc(var(--bas) + 74px);background:#061416b8;mask:linear-gradient(#0000 30px,#000 58px calc(100% - var(--basc) - 96px),#0000 calc(100% - var(--basc) - 50px));user-select:text}
.fil{max-width:1100px;margin:auto;padding-top:calc(var(--haut) + 14px);display:grid;gap:26px}
.bilan{font-size:clamp(24px,5cqmin,38px);font-weight:750;font-stretch:80%;line-height:1.18;max-width:26em}.bilan b{color:var(--sable);font-weight:800}
.cartes{display:flex;flex-wrap:wrap;gap:26px 30px}
.cp{width:min(300px,100%);background:var(--os);color:var(--encre);padding:9px 9px 14px;display:grid;gap:6px;align-content:start;box-shadow:0 12px 30px #0006}
.cp:nth-child(3n+1){transform:rotate(-1.6deg)}.cp:nth-child(3n+2){transform:rotate(1.1deg)}.cp:nth-child(3n){transform:rotate(-.6deg)}
.cp canvas{width:100%;display:block}.cp h3{font-size:25px}.cp p,.cp li{font-size:14px;line-height:1.35}.cp ul,.recit-arr ul{padding:0;list-style:none;display:grid;gap:5px}.cp .nr{color:#5e6f6b}
.cp .lien{justify-self:start;font-size:14px}.cp form{display:flex;gap:8px}.cp input{flex:1;border:0;border-bottom:3px solid var(--encre);background:none;font-size:18px;font-weight:700}
.aurore{display:grid;gap:14px;max-width:40em;font-size:19px;line-height:1.45}
.sorties{font-variant-numeric:tabular-nums;display:grid;gap:4px}.sorties div{display:grid;grid-template-columns:4.6em 1fr auto auto;gap:12px;align-items:baseline}
.garde{display:flex;flex-wrap:wrap;gap:6px 24px}.garde textarea{flex:1 0 100%;height:90px;background:#04100f;border:1px solid #ffffff40;font:13px/1.35 ui-monospace,monospace;padding:8px}

/* vol : le centre appartient au vaisseau, tout le reste tient sur les bords */
.vol{pointer-events:none;text-shadow:0 1px 8px #04100f,0 0 3px #04100f}.vol::before{content:"";position:absolute;inset:0;background:linear-gradient(#061416a0,#06141600 26%,#06141600 70%,#061416b8)}
.vol.bas{--z:var(--froid)}.vol.trop{--z:var(--feu)}
.consigne{position:absolute;left:18px;top:calc(var(--haut) - 2px);width:36cqw}
.phase{font-size:clamp(14px,4cqh,24px);font-weight:650;line-height:1.15}.ordre{font-size:clamp(25px,8.6cqh,64px);color:var(--z)}.recit{font-size:clamp(14px,3.8cqh,22px);line-height:1.25;margin-top:5px}.recit[hidden]{display:none!important}
.cap{position:absolute;right:18px;top:12px;width:var(--cote);display:grid;justify-items:end;line-height:1.15;font-size:clamp(14px,4cqh,24px);font-weight:650}
.cap b{font-size:1.45em;font-weight:800;font-stretch:78%;font-variant-numeric:tabular-nums}.cap .mult{color:var(--sable)}.cap .retard{font-style:normal;font-weight:750;color:var(--froid)}.cap .retard:empty{display:none}
.demo{pointer-events:auto;min-height:44px;font-weight:700;font-size:14px;color:var(--os);text-decoration:underline;text-underline-offset:4px}.demo[hidden]{display:none}
.mes{position:absolute;bottom:calc(var(--basc) + 22px);line-height:.8;display:grid;gap:6px}
.mes b{font-size:clamp(48px,18cqh,150px);font-weight:800;font-stretch:68%;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.mes span{font-size:clamp(14px,4cqh,24px);font-weight:700;font-stretch:88%;line-height:1;white-space:nowrap}
.watts{left:18px}.cadence{right:18px;text-align:right;justify-items:end}.vol:not(.sprint) .cadence b,.vol.sprint .watts b{color:var(--z)}
.vit{position:relative;width:clamp(110px,34cqh,250px);height:clamp(6px,1.8cqh,12px);background:linear-gradient(90deg,#ffffff3a 69.2%,#7be0cd70 69.2% 76.9%,#ffffff1c 76.9%);transform:skewX(-24deg)}
.cadence b{margin-bottom:calc(clamp(6px,1.8cqh,12px) + 6px)}
.vit::after{content:"";position:absolute;left:76.9%;top:-3px;bottom:-3px;width:3px;background:var(--os)}
.vit i,.vit u{position:absolute;top:0;bottom:0;left:0;width:calc(var(--w,0)*76.9%);background:var(--menthe);transition:width .3s}.vit u{left:78%;width:calc(var(--s,0)*22%);background:repeating-linear-gradient(90deg,var(--feu) 0 5px,#0000 5px 9px)}
.lent .vit i{background:var(--froid)}.exces .watts span{color:#ff9a7d}.lent .watts span{color:var(--froid)}
.pas{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--bas) + 18px);width:min(560px,56cqw);display:flex;align-items:center;gap:10px}
.pas p{display:contents}.pas b,.pas span{line-height:1;white-space:nowrap}.pas b{order:0;font-size:clamp(25px,8cqh,46px);font-weight:800;font-stretch:76%;font-variant-numeric:tabular-nums}.pas span{order:2;font-size:clamp(14px,4cqh,24px);font-weight:650}
.cadran{order:1;display:block;flex:1;width:0;height:clamp(20px,6.4cqh,34px)}
.profil{position:absolute;left:0;bottom:var(--basc);width:100%;height:16px}
.toast{position:absolute;left:50%;top:62px;transform:translate(-50%,-8px);font-size:clamp(16px,4.4cqh,28px);font-weight:750;display:flex;gap:9px;align-items:center;white-space:nowrap;opacity:0;transition:opacity .3s,transform .3s;text-shadow:0 1px 10px #04100f,0 0 4px #04100f}.toast.on{opacity:1;transform:translate(-50%,0)}.toast svg{width:1.2em;height:1.2em;flex:none}

.pause{position:absolute;inset:0;z-index:6;display:grid;align-content:center;justify-items:center;gap:14px;text-align:center;padding:var(--haut) 22px var(--bas);background:radial-gradient(#061416e0,#06141690)}.pause[hidden]{display:none}.pause.sous{visibility:hidden}
.pause h2{font-size:clamp(44px,15cqmin,110px)}.pause p{font-size:clamp(17px,4.4cqmin,24px);line-height:1.3;max-width:30em}.pause div{display:flex;flex-wrap:wrap;gap:8px 26px;justify-content:center;align-items:center}
.jeu:has(.pause:not([hidden])) .vol :is(.consigne,.mes,.pas,.toast,.demo){visibility:hidden}

/* arrivée : la carte postale qu'on rapporte */
.recit-arr{position:absolute;right:16px;top:var(--haut);bottom:calc(var(--bas) + 10px);width:min(760px,62cqw);overflow:auto;scrollbar-width:none;background:var(--os);color:var(--encre);padding:12px;display:grid;grid-template-columns:1fr 1fr;gap:4px 18px;align-content:start;user-select:text;box-shadow:0 16px 40px #0007}
.recit-arr>div{display:grid;gap:9px;align-content:start}.recit-arr>div:first-child{position:sticky;top:0}.recit-arr canvas{width:100%;display:block}.recit-arr h1{font-size:clamp(34px,10.5cqh,64px)}.recit-arr li{font-size:15.5px;line-height:1.35}.recit-arr .vieux{color:#5e6f6b}
.recit-arr .frag{font-size:18px;font-weight:600;line-height:1.4;border-left:0;padding:10px 0;border-top:3px dotted #13232659;border-bottom:3px dotted #13232659}
.gal{font-size:22px;font-weight:800;font-stretch:80%;line-height:1.15}.gal u{color:#c8361a;text-decoration:none}
.trace{height:12px;background:#d9caab;position:relative}.trace i,.trace u{position:absolute;top:0;bottom:0;left:0;background:var(--encre)}.trace u{background:var(--feu)}
.gagne{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:21px}.recit-arr .aller{width:100%}

.serre .pl{width:84px}.serre .pl img{width:42px;height:42px}.serre .pl.anx img{width:60px;height:60px;margin:-9px}.serre .pl b{font-size:18px}.serre .pl span,.serre .sec span{display:none}.serre .pl.sel::before{width:50px;height:50px}

@container (max-height:480px){.nav{gap:18px}.nav button{font-size:18px}.souche{height:78px;padding:6px 36px 6px 16px;gap:6px}.souche img{width:56px;height:56px}.souche h2{font-size:25px}.souche div div{font-size:13px}.papier{mask-position:0 -8px}.trajet span,.note{font-size:13.5px}.aller{font-size:19px;padding:6px 16px;min-height:50px}.mods button{font-size:19px}.mods [aria-pressed=true]{font-size:24px}.detail h2{font-size:26px}.detail p{font-size:14.5px}.cartouche p{font-size:14px}
.recit{display:none}.vol .recit.iris{display:block}.papier .second{min-height:36px}.corps{gap:7px;padding:10px 14px 12px}.trajet b{font-size:42px}.mods button{min-height:42px}}
@container (orientation:landscape) and (max-width:900px){.nav{gap:11px}.nav button{font-size:16px}.nav [aria-current]::after{right:0}
.cartouche{top:calc(var(--haut) - 6px)}.mods{top:calc(var(--haut) - 10px)}.mods button{min-height:38px}.niv i{width:11px;height:6px}.billet{width:calc(var(--cote) - 6px)}}
@container (orientation:landscape) and (max-width:765px){.billet{width:148px}.souche img{display:none}}
@container (orientation:landscape) and (max-height:345px){.cartouche p{display:none}.papier .note{display:none}.mods button{min-height:34px}.mods{top:46px}.detail p{font-size:13.5px}}
@container (orientation:portrait){
 .trajet{display:flex;align-items:center;gap:14px}.trajet b{flex:none}.res0{display:none}
 .cartouche{top:calc(var(--haut) + 6px);width:auto;right:18px}.cartouche p{max-width:19em}.cartouche .pct{font-size:20cqw}
 .stock{top:calc(var(--haut) + 14px)}.jeu[data-ecran] .cartouche h2{font-size:9.5cqw;max-width:66cqw}
 .jeu .stock{display:flex;gap:14px}.jeu:is([data-ecran=vol],[data-ecran=arrivee],[data-ecran=carnet],[data-secteur]) .stock{display:none}
 .billet{left:10px;right:10px;width:auto;top:auto;bottom:calc(var(--bas) + 8px);max-height:72%;z-index:5}
 .mods{top:auto;left:18px;right:18px;bottom:calc(var(--bas) + var(--nav) + 184px);display:flex;justify-content:space-between}.mods button{min-height:46px;display:grid;justify-items:start;align-content:center;gap:6px;font-size:4.5cqw;line-height:1}.mods [aria-pressed=true]{font-size:4.5cqw}.mods [aria-pressed=true]{box-shadow:inset 0 -3px var(--feu)}.niv{gap:2px}.niv i{width:9px;height:5px}.detail{left:18px;right:18px;width:auto;bottom:auto;top:calc(100% - var(--bas) - var(--nav) - 184px)}
 .consigne{top:calc(var(--haut) + 6px);width:auto;right:112px}.phase{font-size:4.1cqw}.ordre{font-size:8.4cqw}.recit{display:block;font-size:3.9cqw;margin-right:-70px}
 .cap{top:calc(var(--haut) + 6px);width:auto;font-size:3.9cqw}.cap p span{display:none}.cap b{font-size:1.5em}
 .mes{bottom:calc(var(--bas) + 24px)}.mes b{font-size:min(16cqw,72px)}.mes span{font-size:3.8cqw}.vit{width:30cqw;height:6px}.cadence b{margin-bottom:12px}
 .pas{display:block;left:18px;right:18px;width:auto;transform:none;bottom:calc(var(--bas) + 24px);height:calc(min(16cqw,72px) + 62px)}.pas p{position:absolute;left:0;right:0;bottom:0;display:grid;justify-items:center;gap:8px;font-size:3.8cqw}.pas b{font-size:9.4cqw;line-height:.8}.pas span{font-size:3.8cqw}.cadran{width:100%;height:26px}
 .toast{top:calc(var(--haut) + 92px)}
 .recit-arr{left:12px;right:12px;width:auto;top:36%;grid-template-columns:1fr;gap:14px}.recit-arr>div:first-child{position:static}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;
