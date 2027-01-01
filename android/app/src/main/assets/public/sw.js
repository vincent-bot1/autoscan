/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "22b150665e81ee80a00062cb15423181"
  }, {
    "url": "pwa-512x512.png",
    "revision": "5f2e203c3517b6b5fad0a531f3a519b5"
  }, {
    "url": "pwa-192x192.png",
    "revision": "708f60b6235fcc3a9cb24cfea061cf73"
  }, {
    "url": "index.html",
    "revision": "2f2dc097982a7764c648e5805c462cf3"
  }, {
    "url": "icon.svg",
    "revision": "5144dab6aea9e9a80203dbbe55b93c9b"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "046c19f125d28b436083bdf8f6bf4e0d"
  }, {
    "url": "assets/wrench-DhwtAqp3.js",
    "revision": null
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/volume-x-BmZaZP32.js",
    "revision": null
  }, {
    "url": "assets/trash-2-DWgHBvm2.js",
    "revision": null
  }, {
    "url": "assets/send-BTfIPzQr.js",
    "revision": null
  }, {
    "url": "assets/search-DcWrgt9q.js",
    "revision": null
  }, {
    "url": "assets/rotate-ccw-tjF9iBH0.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-BWaJ3C7D.js",
    "revision": null
  }, {
    "url": "assets/react-2qo6MNwr.js",
    "revision": null
  }, {
    "url": "assets/plus-bFZjv_uB.js",
    "revision": null
  }, {
    "url": "assets/play-jDmr6GkE.js",
    "revision": null
  }, {
    "url": "assets/pause-BQ-h6ngi.js",
    "revision": null
  }, {
    "url": "assets/index-C1iL3jXd.css",
    "revision": null
  }, {
    "url": "assets/index-AWshsfOf.js",
    "revision": null
  }, {
    "url": "assets/fuel-CEbvTsJZ.js",
    "revision": null
  }, {
    "url": "assets/diagnosticWizards-DTOGvooM.js",
    "revision": null
  }, {
    "url": "assets/cpu-5PUm6W4u.js",
    "revision": null
  }, {
    "url": "assets/circle-question-mark-FAVerMZD.js",
    "revision": null
  }, {
    "url": "assets/circle-check-DyWKDGms.js",
    "revision": null
  }, {
    "url": "assets/browser-c0q6sMiE.js",
    "revision": null
  }, {
    "url": "assets/HistoryView-BNZI_kzY.js",
    "revision": null
  }, {
    "url": "assets/DiagnosticsView-DVj-oU9b.js",
    "revision": null
  }, {
    "url": "assets/DashboardView-38wTyL9m.js",
    "revision": null
  }, {
    "url": "assets/ConnectView-DpogynBa.js",
    "revision": null
  }, {
    "url": "assets/AiMechanicView-bzhfQjII.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "046c19f125d28b436083bdf8f6bf4e0d"
  }, {
    "url": "icon.svg",
    "revision": "5144dab6aea9e9a80203dbbe55b93c9b"
  }, {
    "url": "pwa-192x192.png",
    "revision": "708f60b6235fcc3a9cb24cfea061cf73"
  }, {
    "url": "pwa-512x512.png",
    "revision": "5f2e203c3517b6b5fad0a531f3a519b5"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "22b150665e81ee80a00062cb15423181"
  }, {
    "url": "manifest.webmanifest",
    "revision": "3f3644026ef67d266a8bb73973c75e79"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//, /^\/manifest\./, /^\/sw\.js$/]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
