// Touch him and the anger comes up again.
const layers = ['word', 'hair'].map((id) => document.getElementById(id));
const again = () => { for (const l of layers) for (const a of l.getAnimations()) { a.cancel(); a.play(); } };
document.getElementById('rise').addEventListener('click', again);
