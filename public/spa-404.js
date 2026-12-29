// GitHub Pages SPA redirect (encode step). Pages serves 404.html for any
// unknown path; we convert the path into a query string and redirect to the
// app root, where spa-restore.js restores it.
// Based on https://github.com/rafgraph/spa-github-pages (MIT).
// pathSegmentsToKeep = 1 because the site lives at /invitation-platform/.
(function () {
  var pathSegmentsToKeep = 1;
  var l = window.location;
  l.replace(
    l.protocol +
      '//' +
      l.hostname +
      (l.port ? ':' + l.port : '') +
      l.pathname
        .split('/')
        .slice(0, 1 + pathSegmentsToKeep)
        .join('/') +
      '/?/' +
      l.pathname.slice(1).split('/').slice(pathSegmentsToKeep).join('/').replace(/&/g, '~and~') +
      (l.search ? '&' + l.search.slice(1).replace(/&/g, '~and~') : '') +
      l.hash,
  );
})();
