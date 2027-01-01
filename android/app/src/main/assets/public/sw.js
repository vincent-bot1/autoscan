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
    "revision": "f2d84cadd301a1bc567c82388c31d3b0"
  }, {
    "url": "icon.svg",
    "revision": "5144dab6aea9e9a80203dbbe55b93c9b"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "046c19f125d28b436083bdf8f6bf4e0d"
  }, {
    "url": "assets/wrench-8C4nLRuD.js",
    "revision": null
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/volume-x-8GFG4xN_.js",
    "revision": null
  }, {
    "url": "assets/units-nWZbKX-g.js",
    "revision": null
  }, {
    "url": "assets/send-D6ZV3NUb.js",
    "revision": null
  }, {
    "url": "assets/search-AyTG-vXe.js",
    "revision": null
  }, {
    "url": "assets/rotate-ccw-D0RGvT3P.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-BWaJ3C7D.js",
    "revision": null
  }, {
    "url": "assets/react-D1t3dcDV.js",
    "revision": null
  }, {
    "url": "assets/plus-DWRAWQnn.js",
    "revision": null
  }, {
    "url": "assets/play-BfLSvEGU.js",
    "revision": null
  }, {
    "url": "assets/pause-Dlp7By_C.js",
    "revision": null
  }, {
    "url": "assets/index-BtWIgRDp.css",
    "revision": null
  }, {
    "url": "assets/index-BZb366Yj.js",
    "revision": null
  }, {
    "url": "assets/fuel-Dl24PpYZ.js",
    "revision": null
  }, {
    "url": "assets/diagnosticWizards-BHi2Nvsd.js",
    "revision": null
  }, {
    "url": "assets/circle-check-BcS81AJn.js",
    "revision": null
  }, {
    "url": "assets/browser-c0q6sMiE.js",
    "revision": null
  }, {
    "url": "assets/HistoryView-DSbcid_h.js",
    "revision": null
  }, {
    "url": "assets/DiagnosticsView-DELtlIE8.js",
    "revision": null
  }, {
    "url": "assets/DashboardView-BrzvZKJx.js",
    "revision": null
  }, {
    "url": "assets/ConnectView-Ce6YgDZI.js",
    "revision": null
  }, {
    "url": "assets/AiMechanicView-D2igz-Hv.js",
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
    "revision": "370a81bdf8dea741891d1dff028aa312"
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
