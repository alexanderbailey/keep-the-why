'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const year = new Date().getFullYear();
  const footer = document.querySelector('footer p');
  if (footer) {
    footer.textContent = `© ${year} The North Pole. All rights reserved.`;
  }
});
