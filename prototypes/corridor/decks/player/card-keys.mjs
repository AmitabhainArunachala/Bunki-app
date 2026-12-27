/** SRS Study Room · a key pressed under a layer is not the card's.
 * In the study engine 1 to 4, Space and Enter answer the card wherever the focus is. The engine waits for its own boxes;
 * what Bunki lays over the card it cannot know: the room's Menu and Colour sheet, a dialog or a page of the app, a room put
 * away. So one rule decides here, and no list of names: the card has to be what one sees at its place. */

/** Down the middle of the screen. Two of the three have to be the room's, so that a small thing on the glass covers nothing. */
const PLACES=[.25,.5,.75];

/** Whether the room's own screen is what one sees: in the app nothing lies over the frame, and in the frame nothing that is
 * not the engine's own (`root` holds its card, its boxes and its dialogs) lies over the engine. */
export function cardInSight({win,root}) {
  const frame=win.frameElement,{document}=win;
  if(!frame)return true;
  const box=frame.getBoundingClientRect();
  if(!(box.width>0&&box.height>0))return false;
  return PLACES.filter(part=>{
    if(frame.ownerDocument.elementFromPoint(box.left+box.width/2,box.top+box.height*part)!==frame)return false;
    const at=document.elementFromPoint(win.innerWidth/2,win.innerHeight*part);
    return !at||at===document.body||at===document.documentElement||root.contains(at);
  }).length>1;
}

/** Set up before the engine, whose own listener stands on the document too and is then not reached. The layer keeps its
 * keys as ever: Tab and Escape, and Enter or Space on a button in it. */
export function keepCardKeys({win,root}) {
  const {document}=win;
  const hold=event=>{
    if(cardInSight({win,root}))return;
    event.stopImmediatePropagation();
    // nor does the key scroll the page under the layer, or press a button there
    const under=event.target===document.body||event.target===document.documentElement||root.contains(event.target);
    if(under&&event.key!=='Tab'&&!event.metaKey&&!event.ctrlKey)event.preventDefault();
  };
  for(const type of ['keydown','keypress','keyup']){root.addEventListener(type,hold,true);document.addEventListener(type,hold);}
}
