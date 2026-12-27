/** SRS Study Room · a key pressed under a layer is not the card's.
 * In the study engine 1 to 4, Space and Enter answer the card wherever the focus is. The engine waits for its own boxes;
 * what Bunki lays over the card it cannot know: the room's Menu and Colour sheet, a dialog or a page of the app, a room put
 * away. So the rule is decided here, and without a list of names: no open layer is seen, and the card is what one sees at
 * its place. Not held: a small thing that is no layer of its own, such as a line that something was saved. */

/** Down the middle of what is on the screen. Two of the three have to be the room's: a small thing there covers nothing. */
const PLACES=[.25,.5,.75];
/** What says of itself that it is open and wants everything: the browser's own dialogs and every sheet that is marked so. */
const LAYER='dialog[open],[aria-modal="true"]';

/** The part of a box that is on the screen, or null. */
function onScreen(node,{innerWidth,innerHeight}) {
  const box=node.getBoundingClientRect();
  const left=Math.max(0,box.left),right=Math.min(innerWidth,box.left+box.width);
  const top=Math.max(0,box.top),bottom=Math.min(innerHeight,box.top+box.height);
  return right>left&&bottom>top?{x:(left+right)/2,top,height:bottom-top,box}:null;
}

/** An open layer that one sees; one left standing underneath, or out of sight, holds nothing. */
function layerSeen(document,win,own=null) {
  return [...document.querySelectorAll(LAYER)].some(layer=>{
    if(own?.contains(layer))return false;
    const part=onScreen(layer,win),at=part&&document.elementFromPoint(part.x,part.top+part.height/2);
    return !!at&&layer.contains(at);
  });
}

/** Whether the room's own screen is what one sees: no layer is open in the app or in the room, nothing lies over the frame,
 * and in the frame nothing that is not the engine's own (`root` holds its card, its boxes and its dialogs). */
export function cardInSight({win,root}) {
  const frame=win.frameElement,{document}=win;
  if(!frame)return true;
  const app=frame.ownerDocument,part=onScreen(frame,app.defaultView);
  if(!part||layerSeen(app,app.defaultView)||layerSeen(document,win,root))return false;
  return PLACES.filter(place=>{
    const y=part.top+part.height*place;
    if(app.elementFromPoint(part.x,y)!==frame)return false;
    const at=document.elementFromPoint(part.x-part.box.left,y-part.box.top);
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
