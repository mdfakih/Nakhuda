import { wearAgain } from './theme/store';
import { setupBrief } from './ui/brief-form';
import { setupColours } from './ui/colours';
import { throughTheArch } from './ui/curtain';
import { setupMenu } from './ui/menu';
import { setupRecords } from './ui/record';
import { setupRing } from './ui/ring';
import { Voyage, canMove, moving, targetOf } from './voyage';

// Tells public/boot.js that this script has arrived. If it took very long, the page has been set up to do without.
document.documentElement.dataset.awake = '';
document.documentElement.classList.add('js');

const motionSwitch = document.querySelector<HTMLButtonElement>('#motion-toggle');
const motionLabel = document.querySelector<HTMLElement>('#motion-label');

function updateSwitch(failed = false): void {
  if (!motionSwitch || !motionLabel) return;
  motionSwitch.hidden = !canMove();
  motionLabel.textContent = moving() ? 'Pause motion' : failed ? 'Try motion again' : 'Play motion';
}

const voyage = new Voyage(updateSwitch);

function remember(choice: 'on' | 'off'): void {
  try {
    localStorage.setItem('motion', choice);
  } catch {
    // Private windows may refuse storage. The switch still works for this visit.
  }
}

motionSwitch?.addEventListener('click', () => {
  remember(moving() ? 'off' : 'on');
  if (moving()) {
    voyage.pause();
  } else {
    document.documentElement.dataset.chosen = '';
    void voyage.play();
  }
});

/** Links inside the page pass through the arch, so nobody has to watch twenty screens fly by. */
function setupJumps(): void {
  document.addEventListener('click', (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>('a[href*="#"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.pathname !== location.pathname || link.origin !== location.origin) return;
    const target = targetOf(link.hash);
    const scene = target?.dataset.scene;
    if (!target || !scene || !moving() || !voyage.stage) return;
    event.preventDefault();
    void throughTheArch(() => {
      history.pushState(null, '', link.hash);
      voyage.stage?.rest(scene);
      const heading = target.querySelector<HTMLElement>('h2') ?? target;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    });
  });
}

wearAgain();
setupMenu();
setupColours();
setupRecords(moving);
setupRing(moving);
setupBrief();
setupJumps();
updateSwitch();
void voyage.begin();
