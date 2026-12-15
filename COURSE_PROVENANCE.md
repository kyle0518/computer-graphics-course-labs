# Course-site provenance

| Source files | Provenance and purpose |
| --- | --- |
| course-originals/final/WebGL.js, course-originals/final/index.html | Exact already-public files from this repository’s 8be8c48f77b156cc1fb4d431d6c740e5826db707. Raw SHA-256 is checked before packaging. The archival source and HTML entry remain byte-for-byte intact. The package adds navigation, status and styles to the HTML. |
| course-runtime/final-support.js, final-camera.js and build-final.cjs | Maintained source and deterministic build edits for the deployed final `WebGL.js`. The build combines them with the checksum-pinned archive, rather than keeping a second full copy. Changes cover shader/model error handling, cubemap completeness, unused camera math in the shadow pass, and pointer-driven yaw/pitch. Authored shaders, geometry, starting camera positions and look vectors, gameplay, render order, and assets are not replaced. |
| course-faithful/hw1/index.html and WebGL.js | Newly written for this project to match the 400×400 RGB primitive drawing exercise, including sizes, shortcuts, primitive modes, and per-shape limit. Does not contain the classroom starter source, assignment text, or student files. |
| course-faithful/hw2/index.html and WebGL.js | Newly written page and WebGL code reproducing the 400×400 hierarchical crane, original colors, transform order, and seven slider ranges. Matrix math uses the exact cuon-matrix.js file already in this repository; this artifact serves one shared copy. |
| course-site/ | Newly written navigation, accessibility and viewport integration, independently authored lab GPU helper, and asset credits. The final project’s original camera/render layout inside the canvas is untouched. |
| build-pages.js, tests/original_smoke.py, tests/camera_smoke.py, tests/final-runtime.test.cjs, tests/final-camera.test.cjs, tests/browser_smoke.py, README.md, .gitattributes | Project-owned packaging, verification, and documentation updates. |
| Existing models, materials, photos and utilities | Already-public bytes inherited from the historical final, not new blobs. Individual SHA-256 digests are pinned in build-pages.js; no download or blanket tree copy at build time. Credits preserve known PixelMannen, kanda and matsuda, and Google Inc. notices and distinguish uncertain sources. This does not grant a project-wide license for third-party content. |
| alternate/ in the artifact | Prior repository Canvas implementation, clearly labeled as a separate adaptation. The alternate has different game rules and is not presented as the original. |

Each archived skybox face inherits the global pixel-unpack state at upload, which can differ before and after the first 2D texture. The maintenance layer deliberately retains that behavior. The optional browser parity test controls the effective face-unpack state for both observed orders and compares exact framebuffer bytes against the archive.

No local reports, archived submissions, linked coursework documents, user file paths, unfinished homework, or raw private homework source are included in the commit or Pages artifact.
