# Third-party notices

md2web itself is licensed under [GPL-3.0-or-later](LICENSE). It includes or
ships the following components, which keep their own licenses.

| Component | Version | License | Used for |
|---|---|---|---|
| [markdown-it](https://github.com/markdown-it/markdown-it), with [markdown-it-footnote](https://github.com/markdown-it/markdown-it-footnote) and [markdown-it-sup](https://github.com/markdown-it/markdown-it-sup) | vendored in `reader/vendor/` | MIT; markdown-it carries entities (BSD-2-Clause), linkify-it, mdurl, punycode.js and uc.micro (MIT) | Markdown to HTML, in the shared reader (`reader/`) |
| [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) | see each example's `theme/fonts/README.md` | SIL OFL 1.1 | The font of the examples' themes (`examples/<name>/theme/fonts/`) |
| [Node.js](https://nodejs.org) | see `dev/deb/node.sha256` | MIT, with components under their own licenses | Runs the engine, bundled in the `.deb` |
| [The Nu Html Checker (vnu)](https://validator.github.io/validator/) | the build image's, pinned by digest in `engine/docker/Dockerfile.build` | MIT, with components under their own licenses, whose texts `vnu.jar` carries | `md2web check`, bundled in the `.deb` (`/usr/lib/md2web/vnu/`) |

Development tools (Biome, TypeScript) are not distributed.
The tools the engine calls (vips, avifenc, lftp, curl, bsdtar, ssh, sshpass)
come from the system, as the `.deb`'s dependencies, never bundled.

## markdown-it and its plugins

The reader (`reader/`, shared with md2pdf) reads Markdown with markdown-it, and
vendors it with two plugins in `reader/vendor/`, each with its license file.
The engine and the `.deb` carry them as they are, so their notices are
reproduced here.

| Component | Copyright | License |
|---|---|---|
| markdown-it | (c) 2014 Vitaly Puzrin, Alex Kocharin | MIT |
| markdown-it-footnote, markdown-it-sup | (c) 2014-2015 Vitaly Puzrin, Alex Kocharin | MIT |
| linkify-it | (c) 2015 Vitaly Puzrin | MIT |
| mdurl | (c) 2015 Vitaly Puzrin, Alex Kocharin; its `parse` is based on Joyent's Node.js `url`, (c) Joyent, Inc. and other Node contributors | MIT |
| punycode.js, uc.micro | (c) Mathias Bynens | MIT |
| entities | (c) Felix Böhm | BSD-2-Clause, reproduced below |

The MIT license of each is reproduced below.

### entities, BSD-2-Clause

Copyright (c) Felix Böhm. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

Redistributions of source code must retain the above copyright notice, this
list of conditions and the following disclaimer.

Redistributions in binary form must reproduce the above copyright notice, this
list of conditions and the following disclaimer in the documentation and/or
other materials provided with the distribution.

THIS IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

## MIT license

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Atkinson Hyperlegible

Copyright 2020 Braille Institute of America, Inc. Licensed under the SIL Open
Font License 1.1. The full text is in the `OFL.txt` of each example's
`theme/fonts/` folder, shipped with the examples in `/usr/lib/md2web/examples/`.

## Node.js

The `.deb` carries the official Node.js binary, downloaded from nodejs.org and
checked against the sha256 pinned in [dev/deb/node.sha256](dev/deb/node.sha256).
Node.js is MIT-licensed and bundles other components (V8, OpenSSL, ICU, libuv,
zlib and more) under their own licenses. The `LICENSE` file of its archive lists
them all; the `.deb` installs it as `/usr/share/doc/md2web/node-LICENSE`.

Its source is at <https://github.com/nodejs/node>. Nothing of Node is modified:
the binary is the one nodejs.org publishes.
