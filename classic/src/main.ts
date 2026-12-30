import { setupBrief } from '../../src/ui/brief-form';
import { setupStageList } from './stage-list';

/** Every page can be read without this. It marks the current page, changes the stage drawings and runs the contact form. */
function markCurrentPage(): void {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.site-nav a')) {
    if (location.pathname === link.pathname) link.setAttribute('aria-current', 'page');
    else if (location.pathname.startsWith(link.pathname)) link.setAttribute('aria-current', 'true');
  }
}

markCurrentPage();
setupStageList(document.querySelector<HTMLElement>('#stage-view'));

const writing = document.querySelector<HTMLElement>('#write');
if (writing) {
  setupBrief();
  writing.hidden = false;
}
