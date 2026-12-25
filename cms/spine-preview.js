/* What SPINE's preview (cms/preview-words.js) needs to know about this website. Loaded only inside SPINE's frame, by one line at
   the end of assets/js/app.js that the hand publish adds. */
window.SPINE_SITE = {
  /* some words stand in the closed panels and folded rows of the home page: open the one that is asked for */
  show: function (el) {
    var panel = el.closest('.fac-panel[hidden]'), by = panel && document.querySelector('[aria-controls="' + panel.id + '"]'), fold = el.closest('details:not([open])');
    if (by) by.click();
    if (fold && !el.closest('summary')) fold.open = true;
  }
};
/* the preview waits for pages that take over their own markup (React). These do not: say that there is nothing to wait for */
(document.querySelector('main') || document.body).__reactNothing = true;
