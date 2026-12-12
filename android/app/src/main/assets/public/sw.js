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
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "371f1f51b283a4dcdef657bfa28674b5"
  }, {
    "url": "pwa-512x512.png",
    "revision": "1d7f8513ac5c44e8972255c58116cd15"
  }, {
    "url": "pwa-192x192.png",
    "revision": "b9cd681f4fbc022c2121a1ac81d9cb2c"
  }, {
    "url": "index.html",
    "revision": "168e3091b8a6f6ae5b2ee22661829efe"
  }, {
    "url": "icon.svg",
    "revision": "d9ef2e22e036e52a3ed03e1c0b1ba5e0"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "9d272906b8d3224add35474ef99c73a3"
  }, {
    "url": "assets/index-DTeBwuDo.css",
    "revision": null
  }, {
    "url": "assets/index-D9jkqj0s.js",
    "revision": null
  }, {
    "url": "assets/aistudio/file_00000000dbd082109cfe180c04daf117_50fb028d.png",
    "revision": null
  }, {
    "url": "assets/aistudio/IMG_20260620_100128_072_406b2b5f.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/367d32ea-548b-4de6-91bf-2c3917dac6fc_0_watermark_8ad62736.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "9d272906b8d3224add35474ef99c73a3"
  }, {
    "url": "icon.svg",
    "revision": "d9ef2e22e036e52a3ed03e1c0b1ba5e0"
  }, {
    "url": "pwa-192x192.png",
    "revision": "b9cd681f4fbc022c2121a1ac81d9cb2c"
  }, {
    "url": "pwa-512x512.png",
    "revision": "1d7f8513ac5c44e8972255c58116cd15"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "371f1f51b283a4dcdef657bfa28674b5"
  }, {
    "url": "manifest.webmanifest",
    "revision": "8b64a8ac9814e388e90fbd8a2ea45c1f"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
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
