/* global document, setTimeout, clearTimeout */
// The word is written again, stroke by stroke, and く ends at the painted brush.
{const o=document.getElementById('open');let t=0;
document.getElementById('again').onclick=()=>{clearTimeout(t);o.classList.remove('writing');void o.offsetWidth;o.classList.add('writing');o.scrollIntoView({block:'start',behavior:'smooth'});t=setTimeout(()=>o.classList.remove('writing'),8474)};}
