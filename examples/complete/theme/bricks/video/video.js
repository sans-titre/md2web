/*
 * video.js — the video facade: a preview with a play mark that the host's
 * player replaces on a click, so a page nobody plays makes no request to the
 * host. Without JS, the facade is a plain link to the video. Only the pages
 * with a video carry it.
 */
(function () {
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.video-facade').forEach(function (a) {
      a.addEventListener('click', function (event) {
        event.preventDefault();
        const img = a.querySelector('img');
        const player = document.createElement('iframe');
        const src = new URL(a.dataset.embed);
        src.searchParams.set('autoplay', '1');
        player.src = src.href;
        player.allow = 'autoplay; fullscreen; picture-in-picture';
        player.allowFullscreen = true;
        player.title = img.alt;
        player.style.aspectRatio = img.getAttribute('width') + ' / ' + img.getAttribute('height');
        a.replaceWith(player);
      });
    });
  });
})();
