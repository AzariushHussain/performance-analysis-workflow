document.querySelectorAll('.has-tooltip').forEach(trigger => {
  trigger.addEventListener('keydown', event => {
    if (event.key === 'Escape') trigger.classList.add('tooltip-dismissed');
  });
  trigger.addEventListener('pointerleave', () => trigger.classList.remove('tooltip-dismissed'));
  trigger.addEventListener('focusout', event => {
    if (!trigger.contains(event.relatedTarget)) trigger.classList.remove('tooltip-dismissed');
  });
});
