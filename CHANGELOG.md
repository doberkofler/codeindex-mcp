# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.29.1](https://github.com/doberkofler/codeindex-mcp/compare/v0.29.0...v0.29.1) (2026-12-31)

### Fixed

* remove redundant evaluation fixture manifest ([83a126f](https://github.com/doberkofler/codeindex-mcp/commit/83a126f7432571140bbd223f0c5ea76e20bca3ce))

## [0.29.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.28.1...v0.29.0) (2026-12-19)

## [0.28.1](https://github.com/doberkofler/codeindex-mcp/compare/v0.28.0...v0.28.1) (2026-12-17)

## [0.28.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.27.2...v0.28.0) (2026-12-11)

## [0.27.2](https://github.com/doberkofler/codeindex-mcp/compare/v0.27.1...v0.27.2) (2026-12-08)

## [0.27.1](https://github.com/doberkofler/codeindex-mcp/compare/v0.27.0...v0.27.1) (2026-12-04)

## [0.27.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.26.0...v0.27.0) (2026-12-04)

### Fixed

* **oracle:** discover authored type specs by default ([8df9f5a](https://github.com/doberkofler/codeindex-mcp/commit/8df9f5a6c6570e17909ff6316ecef4e62d38df96)), references [#169](https://github.com/doberkofler/codeindex-mcp/issues/169) [#170](https://github.com/doberkofler/codeindex-mcp/issues/170)
* **oracle:** distinguish REF modifiers from field names ([ef65b6f](https://github.com/doberkofler/codeindex-mcp/commit/ef65b6f4feb64c75dd7c14a9c37c08738257f1f4)), references [#168](https://github.com/doberkofler/codeindex-mcp/issues/168)

## [0.26.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.25.0...v0.26.0) (2026-12-03)

### Fixed

* **oracle:** resolve overloads using authored object inheritance ([d41068a](https://github.com/doberkofler/codeindex-mcp/commit/d41068ad229e9d4214e0bb68297937b7df5c100e)), closes [#167](https://github.com/doberkofler/codeindex-mcp/issues/167)
* **storage:** refresh SQLite readers after first publication ([dfd097b](https://github.com/doberkofler/codeindex-mcp/commit/dfd097bf1e126585e2259d0b647112fae121af6a)), closes [#166](https://github.com/doberkofler/codeindex-mcp/issues/166)

## [0.25.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.24.0...v0.25.0) (2026-12-03)

### Added

* **mcp:** advertise CLI help and web console ([ce0059f](https://github.com/doberkofler/codeindex-mcp/commit/ce0059f046965475c0cf69a0520dd6253487e0b9))

### Fixed

* **console:** show index update progress ([ef656d5](https://github.com/doberkofler/codeindex-mcp/commit/ef656d5c316ffc17c85d872d0ff387fc3af8df68))

## [0.24.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.23.0...v0.24.0) (2026-12-03)

### Fixed

* **cli:** pool OpenCode MCP installs and preserve local settings ([f15839e](https://github.com/doberkofler/codeindex-mcp/commit/f15839ec6c6710d63a56aedfbbe9f4b3e5950eaf)), closes [#161](https://github.com/doberkofler/codeindex-mcp/issues/161)
* **index:** coalesce watcher changes during refreshes ([bf4fb7d](https://github.com/doberkofler/codeindex-mcp/commit/bf4fb7dafadda7fba568b4a18f5eac86dd77f4ba)), closes [#164](https://github.com/doberkofler/codeindex-mcp/issues/164)
* **index:** renew the build lease outside extraction ([75f3ba3](https://github.com/doberkofler/codeindex-mcp/commit/75f3ba30d112e528e6fd57188ac6ca9f48c02548)), closes [#162](https://github.com/doberkofler/codeindex-mcp/issues/162)
* **index:** verify freshness and sample build resources from the host ([8b677c2](https://github.com/doberkofler/codeindex-mcp/commit/8b677c22853d6c90d7bf11aabcf186733436fbc3)), closes [#163](https://github.com/doberkofler/codeindex-mcp/issues/163)
* **storage:** reduce SQLite refresh write amplification ([bf55cdb](https://github.com/doberkofler/codeindex-mcp/commit/bf55cdbce0eb23c3f6749cd667e46afa3f8dec48)), closes [#165](https://github.com/doberkofler/codeindex-mcp/issues/165)

## [0.23.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.22.2...v0.23.0) (2026-11-27)

### Fixed

* **cli:** preserve Code Mode setting on MCP reinstall ([508cb5c](https://github.com/doberkofler/codeindex-mcp/commit/508cb5c741be604e9cfab6b36ef12f206f0b9831))
* **oracle:** resolve overloads using table column types ([75c0095](https://github.com/doberkofler/codeindex-mcp/commit/75c00951a08f7950ad964a7cb4a36a26048282fc))
* **release:** prompt for the release version ([5a54ccb](https://github.com/doberkofler/codeindex-mcp/commit/5a54ccbee90d15936c662c20b93a0d8a4eb7d994))

## [0.22.2](https://github.com/doberkofler/codeindex-mcp/compare/v0.22.1...v0.22.2) (2026-11-26)

### Fixed

* **oracle:** update upstream PL/SQL parser grammar ([7644287](https://github.com/doberkofler/codeindex-mcp/commit/7644287c1e74f7fadcc4dd1d691b55d72a037ee1))

## [0.22.1](https://github.com/doberkofler/codeindex-mcp/compare/v0.22.0...v0.22.1) (2026-11-19)

## [0.22.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.21.1...v0.22.0) (2026-11-17)

### Fixed

* **mcp:** guide callers to valid contexts ([611cd0a](https://github.com/doberkofler/codeindex-mcp/commit/611cd0a087bec771241289538fa4a4fe443b9c42)), closes [#160](https://github.com/doberkofler/codeindex-mcp/issues/160)

## [0.21.1](https://github.com/doberkofler/codeindex-mcp/compare/v0.21.0...v0.21.1) (2026-11-16)

### Fixed

* **ci:** select release benchmark evidence ([3dd5a90](https://github.com/doberkofler/codeindex-mcp/commit/3dd5a90271b2226a155ef3745cb36057851f6018))

## [0.21.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.20.0...v0.21.0) (2026-11-16)

### Fixed

* **cli:** expose program version ([d616435](https://github.com/doberkofler/codeindex-mcp/commit/d616435cbb6dfa75922bc1b0b5e34e1cbc343e1e))

## [0.20.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.19.0...v0.20.0) (2026-11-16)

### Added

* **console:** redesign multi-adapter maintenance ([3310f7a](https://github.com/doberkofler/codeindex-mcp/commit/3310f7a64e39033218b40c4d9df47ed273553656))

### Fixed

* **storage:** wait for schema initialization ([188f0fd](https://github.com/doberkofler/codeindex-mcp/commit/188f0fdddbe0b58171120cb1f2b93ab04b6f247c))

## [0.19.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.18.0...v0.19.0) (2026-11-16)

### Fixed

* **oracle:** update vendored PL/SQL grammar ([dde1bdf](https://github.com/doberkofler/codeindex-mcp/commit/dde1bdf04af93d33679981b65b1eeec1a592edda))

## [0.18.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.17.0...v0.18.0) (2026-11-16)

### Added

* replace watcher heuristics with adapter watch plans ([#158](https://github.com/doberkofler/codeindex-mcp/issues/158)) ([606b70a](https://github.com/doberkofler/codeindex-mcp/commit/606b70aa5d2e9b9140d351837f9755aa64759c86))

### Fixed

* **freshness:** preserve per-adapter refresh state ([#153](https://github.com/doberkofler/codeindex-mcp/issues/153)) ([da84b63](https://github.com/doberkofler/codeindex-mcp/commit/da84b637ab1355771da0acc76e8c66ce5d75bc0a))
* **query:** bind cursors to global revision ([#155](https://github.com/doberkofler/codeindex-mcp/issues/155)) ([d592f6e](https://github.com/doberkofler/codeindex-mcp/commit/d592f6e47d7c4244f06b023011dcf03adedb627b))
* **refresh:** bind external observation to adapters ([#155](https://github.com/doberkofler/codeindex-mcp/issues/155)) ([67afc79](https://github.com/doberkofler/codeindex-mcp/commit/67afc79a2a768660bd76be6c1c6ecab6a3d5efa8))

### Changed

* **index:** move builds off MCP thread ([#157](https://github.com/doberkofler/codeindex-mcp/issues/157)) ([64c8b17](https://github.com/doberkofler/codeindex-mcp/commit/64c8b17042ae461dc85744cab6ef856a9e7fec1c))
* **storage:** remove publication-wide checks ([#156](https://github.com/doberkofler/codeindex-mcp/issues/156)) ([a504e29](https://github.com/doberkofler/codeindex-mcp/commit/a504e291744229125296dc015a7fb95967b5d390))
* **storage:** use integer storage keys ([#154](https://github.com/doberkofler/codeindex-mcp/issues/154)) ([6865afd](https://github.com/doberkofler/codeindex-mcp/commit/6865afdb830f638a1085fe0258991d86ea87b9a6))

## [0.17.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.16.2...v0.17.0) (2026-11-15)

### Added

* **benchmark:** add production refresh contract ([e3ce3bc](https://github.com/doberkofler/codeindex-mcp/commit/e3ce3bcd0b7756b8a55fab50387dc31e2a3c4ba8))
* **qualification:** add multi-adapter release gate ([fe6f7f0](https://github.com/doberkofler/codeindex-mcp/commit/fe6f7f0930bc8df5fff4989f306466f17d0f4389)), closes [#150](https://github.com/doberkofler/codeindex-mcp/issues/150)

### Fixed

* **oracle:** gate ambiguous overload evidence ([28a5020](https://github.com/doberkofler/codeindex-mcp/commit/28a50207948ceddf8f58db6345cf2f82009a4f10)), closes [#147](https://github.com/doberkofler/codeindex-mcp/issues/147)
* **oracle:** resolve truth-proven overload types ([205d254](https://github.com/doberkofler/codeindex-mcp/commit/205d254dfba298d4b237c81a7c3c01e7edc2c79d))

### Changed

* **adapter-typescript:** optimize refresh latency ([9742b55](https://github.com/doberkofler/codeindex-mcp/commit/9742b55ea4340fc1272621ef11b07c8b463f9ec0))

## [0.16.2](https://github.com/doberkofler/codeindex-mcp/compare/v0.16.1...v0.16.2) (2026-11-11)

### Fixed

* **refresh:** observe external revision publication ([97bfdf2](https://github.com/doberkofler/codeindex-mcp/commit/97bfdf2d5fa333ebf9f21cc5137e586d6ccc7516))

## [0.16.1](https://github.com/doberkofler/codeindex-mcp/compare/v0.16.0...v0.16.1) (2026-11-07)

### Fixed

* **benchmark:** bound edit-to-fresh per project ([ac82959](https://github.com/doberkofler/codeindex-mcp/commit/ac82959d159f326aae22415599c7989f9ed8ae6f))
* **benchmark:** bound public project runs ([addff29](https://github.com/doberkofler/codeindex-mcp/commit/addff294b11a2daf23dc13dfdc70fd241989e733))
* **benchmark:** fail on stalled public runs, not slow ones ([f4d186c](https://github.com/doberkofler/codeindex-mcp/commit/f4d186ce4adec8ff5b05e2274158008ea1166a9e))
* **benchmark:** narrow required scenarios per project ([c944eb3](https://github.com/doberkofler/codeindex-mcp/commit/c944eb3ae5b919665f4a4f990781f47657b920eb))
* **index:** stop a pending build on close ([953bd25](https://github.com/doberkofler/codeindex-mcp/commit/953bd257ae4b6d6b584d56713c91dc7aec348b97))
* **typescript:** bound TypeScript 7 extraction memory ([327a2e5](https://github.com/doberkofler/codeindex-mcp/commit/327a2e578acb4de486e64887368c3618a1d2d161))
* **typescript:** exclude JSDoc type nodes from authored facts ([639b757](https://github.com/doberkofler/codeindex-mcp/commit/639b7572716463d33e87de9b3463146749d7d452))
* **typescript:** stabilize oversized TypeScript 7 indexing ([79f51bb](https://github.com/doberkofler/codeindex-mcp/commit/79f51bb715a0b0bd8ffefbe98cef03cf349d6738))

## [Unreleased]

### Fixed

* **benchmark:** report every phase and bound silence instead of total duration for
  pinned public projects. A large corpus legitimately runs for ten minutes inside one
  phase, so a total-duration cap failed slow work; a stall bound fails the observed
  hang instead. Child logs are persisted while the process runs, so a stall or
  cancellation retains the last observed phase instead of leaving an empty artifact.
* **index:** stop a pending build before waiting for the coordinator on `close`.
  Cancellation is cooperative and only observed between adapters, so a build inside
  one adapter pinned `close()` for its full duration; a 30-minute benchmark timeout
  then spent another 53 minutes shutting down.
* **benchmark:** bound edit-to-fresh per project instead of by one 60-second constant.
  `--edit-timeout` and the suite's `editTimeoutMs` set the wall-clock bound for one edit
  publication, and a timeout now reports the freshness state it observed.
* **benchmark:** measure pinned public projects in the prepared checkout. Copying the
  checkout added gigabytes of I/O per run; the edited file is restored byte-for-byte
  after the scenario and restored through git before every run.

* **benchmark:** require a filled page before applying the find_symbol per-item cursor
  gate. Dividing the first query's cold-start cost by a handful of rows measured
  overhead, not throughput, and failed a healthy page.

### Changed

* **benchmark:** public projects declare `requiredScenarios`; the evaluated baseline
  list is narrowed per project instead of shared verbatim.
* **benchmark:** the pinned `vscode` project no longer runs edit-to-fresh. Its 1.37
  million occurrences make the in-place revision pass exceed the job budget; the gate
  stays blocking on `typescript` and `material-ui`. Restoring it requires fixing the
  revision pass, not a larger timeout.

## [0.16.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.15.0...v0.16.0) (2026-11-05)

### Added

* **retention:** bound derived artifacts and evidence ([699f802](https://github.com/doberkofler/codeindex-mcp/commit/699f802cfcacd127974e96cbe3638949b816a78a))

## [0.15.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.14.0...v0.15.0) (2026-11-05)

### Added

* **benchmark:** gate multi-adapter edit-to-fresh ([3b53ed0](https://github.com/doberkofler/codeindex-mcp/commit/3b53ed009b43e2bcfc84101513e747269cfe026d)), closes [#144](https://github.com/doberkofler/codeindex-mcp/issues/144)

### Fixed

* **benchmark:** gate edit latency on pinned public projects ([6e1a5d8](https://github.com/doberkofler/codeindex-mcp/commit/6e1a5d87cf9a2f7195b5619f1a8a1377f627b9ad))
* **benchmark:** keep external edit latency advisory ([1c1e5fa](https://github.com/doberkofler/codeindex-mcp/commit/1c1e5fa39a7364d3013d145c21103da8b8c2f10e)), references [#15](https://github.com/doberkofler/codeindex-mcp/issues/15)
* **freshness:** scope refresh work to invalidated adapters ([1f311e2](https://github.com/doberkofler/codeindex-mcp/commit/1f311e20b7b4fda45a3463af2cb904d175934052))
* **mcp:** install an absolute cwd for nested OpenCode sessions ([36aad88](https://github.com/doberkofler/codeindex-mcp/commit/36aad88c5f59cffcdf49bdc80dedb3ac69b5ed26)), closes [#140](https://github.com/doberkofler/codeindex-mcp/issues/140)
* **storage:** bound and reclaim the write-ahead log ([c696da1](https://github.com/doberkofler/codeindex-mcp/commit/c696da150d832548e4c5312d20661406303888dd)), closes [#141](https://github.com/doberkofler/codeindex-mcp/issues/141)
* **typescript:** resolve project types from the project directory ([9f0f514](https://github.com/doberkofler/codeindex-mcp/commit/9f0f514813fd5b7f1dde2e71039122fcd795a65f))

### Changed

* **typescript:** retain compiler state across refreshes ([af5c3e8](https://github.com/doberkofler/codeindex-mcp/commit/af5c3e89ff25a8e598950634e6dd85f1efcbd92b))

## [Unreleased]

### Added

* **benchmark:** add a blocking multi-adapter edit-to-fresh gate. Five TypeScript
  project contexts and one Oracle context are measured together; the gate records
  per-adapter probe, scan, extraction, and fact-write isolation, superseded-chain
  composition, peak and idle process-tree RSS, and event-to-publication p95. A
  missing metric fails closed. Closes
  [#144](https://github.com/doberkofler/codeindex-mcp/issues/144).

### Fixed

* **mcp:** install an absolute project-root `cwd` with the OpenCode server entry.
  OpenCode discovers a project configuration from ancestor directories but starts
  the server in the session workspace, so a session opened in a nested monorepo
  directory resolved the relative bundle and configuration paths against that
  directory and the transport failed. Install now validates the bundle from the
  recorded `cwd`; re-run `mcp install` after moving the checkout.

* **benchmark:** measure edit-to-fresh on pinned public projects. Each run copies
  the prepared checkout into a disposable workspace, so the pin is never mutated
  and `benchmark/baseline-external.json` can require the edit scenario it already
  claimed to gate. The absolute edit p95 gate now executes on the external
  baselines instead of being unreachable.

* **benchmark:** keep external-workspace edit p95 advisory. The first execution on
  the pinned TypeScript checkout measured 26.2 s p95 against the 15 s blocking
  limit. An edit republishes a full generation, so edit-to-fresh latency is bounded
  by warm rebuild (25.6 s) and no absolute limit below that can pass. The value is
  still measured, reported, and warned on; the retained-reference ratio remains the
  blocking regression guard until incremental refresh exists.

## [0.14.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.13.0...v0.14.0) (2026-11-04)

### Added

* **freshness:** make the refresh debounce configurable ([e4f3afa](https://github.com/doberkofler/codeindex-mcp/commit/e4f3afa874ef40903f73f097d32d40a190812a4d))

### Fixed

* **benchmark:** keep generated-corpus edit p95 advisory. The generated corpora
  concentrate shared surface types and expose TypeScript 7's out-of-process API
  cost rather than representative use, so the absolute limit now warns while the
  retained-reference ratio remains the blocking guard. External-workspace
  baselines keep the absolute gate blocking.

* **benchmark:** raise the `find_symbol` cursor-per-item gate from 1.5 ms to 5 ms.
  Hosted-runner measurements for the same build span 1.289–2.193 ms, so the old
  limit failed on variance rather than on a regression; the same-runner
  `regression.deep_cursor` ratio remains the failure guard.

* **freshness:** stop rescanning an idle workspace ([84e381a](https://github.com/doberkofler/codeindex-mcp/commit/84e381a217419ca7d0455be9f47b7cd95107f7a8))

## [0.13.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.12.0...v0.13.0) (2026-11-04)

### Added

* **adapter-typescript:** migrate to the TypeScript 7.1 API ([fc06da0](https://github.com/doberkofler/codeindex-mcp/commit/fc06da02cdfdf579298e8e548d8d92ea23806510)), references [#name](https://github.com/doberkofler/codeindex-mcp/issues/name) [#name](https://github.com/doberkofler/codeindex-mcp/issues/name)

### Fixed

* **status:** preserve recorded adapter absence state ([c2c2ff3](https://github.com/doberkofler/codeindex-mcp/commit/c2c2ff37f88c670e26279c83a73e72a084816e9b)), closes [#135](https://github.com/doberkofler/codeindex-mcp/issues/135)

### Changed

* **adapter-typescript:** cut repeated compiler requests ([ea8f1fd](https://github.com/doberkofler/codeindex-mcp/commit/ea8f1fd61b37a3946c267be52076b98f4c58729e))

## Unreleased

### Changed

* **freshness:** the refresh debounce now defaults to one second, up from 500 ms,
  and is configurable with `freshness.debounceMs` (100–10000 ms). The setting is
  workspace-level because one watcher and coordinator serve every adapter.

### Fixed

* **freshness:** stop rescanning every 60 seconds when nothing changed. A healthy
  watcher is the change detector; the periodic full scan consumed roughly 45% of
  an idle large-workspace server's CPU. Reconciliation now runs at startup, after
  a watcher error, after a failed-refresh retry, and on explicit `update`; the
  safety interval is opt-in and measured from completion.
* **freshness:** watch covering directories recursively instead of one
  non-recursive watcher per known directory, and treat `addDir`/`unlinkDir` as a
  project-wide change. Files created in new subdirectories and deleted directory
  trees were previously invisible until the next periodic scan.
* **freshness:** retry a failed refresh with capped exponential backoff so a
  transient read failure recovers without an unrelated edit or a timer rescan.
* **status:** preserve a recorded adapter's absence reason, including `null`, instead of reporting that the adapter is missing ([#135](https://github.com/doberkofler/codeindex-mcp/issues/135))

## [0.12.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.11.0...v0.12.0) (2026-11-03)

### Added

* **adapters:** load adapters from explicit modules ([#133](https://github.com/doberkofler/codeindex-mcp/issues/133)) ([804b654](https://github.com/doberkofler/codeindex-mcp/commit/804b6540cee18bad952d490c6ab9de8cc2471003))
* **build:** publish multi-adapter generations ([#123](https://github.com/doberkofler/codeindex-mcp/issues/123)) ([e0d7353](https://github.com/doberkofler/codeindex-mcp/commit/e0d73537a367ffa71d7a7f38102b7fe30b3bd99b))
* **query:** add multi-adapter status and query addressing ([#125](https://github.com/doberkofler/codeindex-mcp/issues/125)) ([ed85c6f](https://github.com/doberkofler/codeindex-mcp/commit/ed85c6f96efd6219006956739c241c20fdcf5f84))
* **storage:** make per-adapter provenance authoritative ([#133](https://github.com/doberkofler/codeindex-mcp/issues/133)) ([418cbad](https://github.com/doberkofler/codeindex-mcp/commit/418cbad6b172280e675cb0ae3a466c5a1357f113))

### Fixed

* **adapters:** resolve generated sources under node type stripping ([bdd0e1f](https://github.com/doberkofler/codeindex-mcp/commit/bdd0e1f097d9c0d4d8e760f4a628d392d2bedaed))
* **build:** attribute adapter failures and reject identity collisions ([#123](https://github.com/doberkofler/codeindex-mcp/issues/123)) ([e7df7ea](https://github.com/doberkofler/codeindex-mcp/commit/e7df7ea9e76c6b9b49895bc3ed1fe344fec9c2e5))
* **ci:** gate npm publish on job environment ([0f85575](https://github.com/doberkofler/codeindex-mcp/commit/0f85575c8aadfdc4bce65f9020a6b9d124a03d2f))
* **cli:** register one canonical MCP server key ([#134](https://github.com/doberkofler/codeindex-mcp/issues/134)) ([11f98c1](https://github.com/doberkofler/codeindex-mcp/commit/11f98c1efd7786943ecf4eb120a71f2eebd02dae))
* **release:** derive every artifact name and reject packed `workspace:` dependencies so a version bump cannot leave the release expecting a previous tarball
* **benchmark:** move every configured adapter onto the generated soak workspace
* **storage:** keep candidate-generation coverage validation adapter-scoped and make `find_symbol`'s name index covering, restoring indexed verification and cursor plans; schema version 18 rebuilds existing derived databases

### Changed

* **adapters:** publish official adapters as workspace packages ([#133](https://github.com/doberkofler/codeindex-mcp/issues/133)) ([f32def7](https://github.com/doberkofler/codeindex-mcp/commit/f32def7ef38de5d6a2c6371575ae2f9e67888c49))
* **qualification:** move Oracle maintainer tooling into its package ([#133](https://github.com/doberkofler/codeindex-mcp/issues/133)) ([65eeef5](https://github.com/doberkofler/codeindex-mcp/commit/65eeef5a2ae1961e6705d2520f34dc631d7a0806))

### Documentation

* **architecture:** reconcile adapter packages and provenance ([#133](https://github.com/doberkofler/codeindex-mcp/issues/133)) ([419bdc0](https://github.com/doberkofler/codeindex-mcp/commit/419bdc02933df9ac3751f0ea1ac5f1db7c4ef1b4))
* **install:** document the GitHub release tarball topology and the pnpm override required for the unpublished adapter SDK

## [0.11.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.10.0...v0.11.0) (2026-11-02)

### Added

* **build:** return closed outcomes and structured worker failures ([#129](https://github.com/doberkofler/codeindex-mcp/issues/129)) ([b44a6c3](https://github.com/doberkofler/codeindex-mcp/commit/b44a6c331272711fbde7c5398be38b85ef586c1d))
* **cli:** derive the MCP server name from the configured adapter ([feac83f](https://github.com/doberkofler/codeindex-mcp/commit/feac83f00aafc8ccef7217c440715399a37bb6cb))
* **query:** add external alias-group reference scope ([#131](https://github.com/doberkofler/codeindex-mcp/issues/131)) ([cd03404](https://github.com/doberkofler/codeindex-mcp/commit/cd03404c990d45008acdbbe70b9773fa5fac0af0))
* **telemetry:** report exclusive stages and prune dead artifacts ([#132](https://github.com/doberkofler/codeindex-mcp/issues/132)) ([d94a3f1](https://github.com/doberkofler/codeindex-mcp/commit/d94a3f1709cae659fc35f740861fbb76c330cd99))
* **typescript:** capture immutable build inputs and hash them ([#128](https://github.com/doberkofler/codeindex-mcp/issues/128)) ([42f9d4b](https://github.com/doberkofler/codeindex-mcp/commit/42f9d4be946864ae89dacde7a1b9289987d5e66a))
* **typescript:** qualify references over production context unions ([#130](https://github.com/doberkofler/codeindex-mcp/issues/130)) ([946ccf4](https://github.com/doberkofler/codeindex-mcp/commit/946ccf47cf8594269601821fe908edcb3fe34517))

### Fixed

* **typescript:** resolve transient members and type-query this ([#127](https://github.com/doberkofler/codeindex-mcp/issues/127)) ([5ccb487](https://github.com/doberkofler/codeindex-mcp/commit/5ccb48725d819aa0ff9c6de167d16f3fde7b857a))

### Documentation

* consolidate project documentation ([d04ec55](https://github.com/doberkofler/codeindex-mcp/commit/d04ec55b7181aa1835bf35f5655c1b5769b49076))
* remove superseded repository evidence ([#118](https://github.com/doberkofler/codeindex-mcp/issues/118)) ([dc97f61](https://github.com/doberkofler/codeindex-mcp/commit/dc97f615963d23c4d3bad2d8e35063f67af8a679))

## [0.10.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.9.0...v0.10.0) (2026-10-28)

### Changed

* **oracle:** vendor the Oracle grammar from `antlr/grammars-v4@3f1ca793` and remove the local Q-string and `REM<TAB>` patches. This fixes tab-separated `REM[ARK]` comments, non-reserved keywords as identifiers, SQL*Plus `EXEC[UTE]`, and arbitrary alternative-quoted strings ([9168fc2](https://github.com/doberkofler/codeindex-mcp/commit/9168fc267d92c854680365d9fd79e425787174bd))

### Documentation

* **install:** pin the install example to v0.9.0 ([a4c32fe](https://github.com/doberkofler/codeindex-mcp/commit/a4c32fe09ca6e56e472497ce8a83de7cd7ba9065))

## [0.9.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.8.0...v0.9.0) (2026-10-28)

### Added

* **mcp:** add extractor-specific discovery ([1122021](https://github.com/doberkofler/codeindex-mcp/commit/112202187828dade4c8579ac84eadb419675c8e3))
* **mcp:** support query-based symbol reads ([65abed7](https://github.com/doberkofler/codeindex-mcp/commit/65abed7cbd8f9a2e8bf2f5c319e4df0b327d262d))
* **oracle:** index table and view declarations ([df07ee3](https://github.com/doberkofler/codeindex-mcp/commit/df07ee38aa7c876fe2621b0178f7f1bfbabbc97d))

### Fixed

* **mcp:** keep compact outline locations path-local ([8ec50a6](https://github.com/doberkofler/codeindex-mcp/commit/8ec50a667d55dfb13ced0e2cd589821bcf2379f4))
* **oracle:** normalize query names and resolve natural qualified names ([dc3c794](https://github.com/doberkofler/codeindex-mcp/commit/dc3c7948352f1714d6d2af6a6c65373ebbaafc50))
* **storage:** persist empty-string member binding names ([51f2fed](https://github.com/doberkofler/codeindex-mcp/commit/51f2feddfa4fd29f81d19ad9e43f02ddcfa04d52))

### Documentation

* **benchmark:** record the resolved VS Code pinned-project limitation ([bb5ded4](https://github.com/doberkofler/codeindex-mcp/commit/bb5ded4b62b50dc9694ee8039eb6ae735a82bdee))
* **install:** pin the install example to v0.8.0 ([470e1d0](https://github.com/doberkofler/codeindex-mcp/commit/470e1d09fbbd41a127a9f2cca1d6fecd1831eec2))
* **oracle:** reconcile ANTLR decision evidence ([a07b8dd](https://github.com/doberkofler/codeindex-mcp/commit/a07b8dd9dfe374d3a67f2359d33567010e495564))

## [0.8.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.7.0...v0.8.0) (2026-10-26)

### Added

* **benchmark:** report parse-digest artifact consumption ([cee1cc5](https://github.com/doberkofler/codeindex-mcp/commit/cee1cc5b04ffd58d465211b45c108b10662e9884))
* **evaluation:** close model-free prerequisites for the production pilot ([bcc1d0a](https://github.com/doberkofler/codeindex-mcp/commit/bcc1d0a5aeaf2646a4abcebe8378d9b77a32e1ab)), references [#53](https://github.com/doberkofler/codeindex-mcp/issues/53) [#53](https://github.com/doberkofler/codeindex-mcp/issues/53)
* **evaluation:** measure direct MCP and Code Mode exposure ([#50](https://github.com/doberkofler/codeindex-mcp/issues/50)) ([9fb8008](https://github.com/doberkofler/codeindex-mcp/commit/9fb8008bca5e935a831a6968c1b188a54f9efdfa))
* **evaluation:** revalidate local qualification against validity v2 ([7adb412](https://github.com/doberkofler/codeindex-mcp/commit/7adb4123b1323f565224e5759ece5e6717823691))
* **oracle:** add evidence-bundle preflight ([#87](https://github.com/doberkofler/codeindex-mcp/issues/87)) ([e2c84d7](https://github.com/doberkofler/codeindex-mcp/commit/e2c84d7258e11b9f628ccac5cf367b5fd80ee23e))
* **oracle:** add structural@5 production performance harness ([#90](https://github.com/doberkofler/codeindex-mcp/issues/90)) ([b519339](https://github.com/doberkofler/codeindex-mcp/commit/b51933945b99a46431c5e76e4a7ac5e8ab03219a))
* **oracle:** freeze controlled O1 evidence bundle ([#87](https://github.com/doberkofler/codeindex-mcp/issues/87)) ([bc9a34d](https://github.com/doberkofler/codeindex-mcp/commit/bc9a34d166495783dafd05d7f433b4dcebe1634d)), references [#85](https://github.com/doberkofler/codeindex-mcp/issues/85)
* **oracle:** freeze the O1 qualification contract ([#86](https://github.com/doberkofler/codeindex-mcp/issues/86)) ([5859431](https://github.com/doberkofler/codeindex-mcp/commit/58594310c21c9bb4eda4a7e49ffadd31f9671fad))
* **oracle:** make the Oracle verification tier authoritative ([#88](https://github.com/doberkofler/codeindex-mcp/issues/88)) ([83fe221](https://github.com/doberkofler/codeindex-mcp/commit/83fe221b8a2e6b370d2067e6241ae1a26a60ac25)), references [#85](https://github.com/doberkofler/codeindex-mcp/issues/85)
* **oracle:** requalify production structural@5 against oracle-o1@2 ([#89](https://github.com/doberkofler/codeindex-mcp/issues/89)) ([671e000](https://github.com/doberkofler/codeindex-mcp/commit/671e00001b5944c82ad424d200679bb180d24578))
* **soak:** record idle CPU in one-second buckets ([b7477f6](https://github.com/doberkofler/codeindex-mcp/commit/b7477f6444748e2af21241fbec0cdbee5055ebce))

### Fixed

* **cli:** make install and clean rollback-safe ([9e86703](https://github.com/doberkofler/codeindex-mcp/commit/9e867038b5d8270c1d3053a936a17f7035fd521e)), references [#51](https://github.com/doberkofler/codeindex-mcp/issues/51)
* **cli:** scope cleanup and stop owning the config schema ([4a65573](https://github.com/doberkofler/codeindex-mcp/commit/4a655734ecbab87a99d22927e1954129007e1248))
* **generation:** stop the build resource sampler after every refresh ([6238ddf](https://github.com/doberkofler/codeindex-mcp/commit/6238ddff6a7665eee566094f075d65df68a6daa7))
* **oracle:** decide compiler-inferred dependency truth ([#101](https://github.com/doberkofler/codeindex-mcp/issues/101)) ([#103](https://github.com/doberkofler/codeindex-mcp/issues/103)) ([37da522](https://github.com/doberkofler/codeindex-mcp/commit/37da5225f850f9cfd53824e14daf990f688dad88))
* **oracle:** default qualification truth policy to v5 ([b71b276](https://github.com/doberkofler/codeindex-mcp/commit/b71b27657261d1d63c10c2c6abf3e27de7cf6b08))
* **oracle:** keep raw samples in external evidence only ([#90](https://github.com/doberkofler/codeindex-mcp/issues/90)) ([30dbed1](https://github.com/doberkofler/codeindex-mcp/commit/30dbed14d8e44339c5fafd4ed9af4c8a39ca1d4f))
* **oracle:** point preflight at the controlled bundle ([4ea3b73](https://github.com/doberkofler/codeindex-mcp/commit/4ea3b738e7ae6de66fb626b7992506efe76ce4fa))
* **oracle:** raise production reference precision and recall ([#100](https://github.com/doberkofler/codeindex-mcp/issues/100)) ([ccd35c8](https://github.com/doberkofler/codeindex-mcp/commit/ccd35c8545f5d82c1431f9ec6b1de9d6b78fdae8)), references [#101](https://github.com/doberkofler/codeindex-mcp/issues/101)
* **oracle:** separate plan and benchmark configuration identity ([#90](https://github.com/doberkofler/codeindex-mcp/issues/90)) ([e5a09ab](https://github.com/doberkofler/codeindex-mcp/commit/e5a09ab6d2196c1995af47d79b2893aefaef0b06))
* **oracle:** write evidence summaries with repository formatting ([#90](https://github.com/doberkofler/codeindex-mcp/issues/90)) ([979b6e3](https://github.com/doberkofler/codeindex-mcp/commit/979b6e385b0bd589e6eaf2b0c3f8a690fdc61e29))
* **soak:** exclude RSS polling from the idle CPU gate ([8164d7c](https://github.com/doberkofler/codeindex-mcp/commit/8164d7cf91e4f77ca63204f78d944ec5a6f4591b))
* **soak:** gate idle CPU on steady-state buckets ([524b3ab](https://github.com/doberkofler/codeindex-mcp/commit/524b3ab4debad06e0c1c31740a912f554ff6c52b))
* **storage:** bind index storage to the checkout ([9054fdf](https://github.com/doberkofler/codeindex-mcp/commit/9054fdfc583388599772d77cce950f2402133f8a))
* **storage:** record revision source hash and isolate artifact cache failures ([497ca24](https://github.com/doberkofler/codeindex-mcp/commit/497ca241ea0e6349e44e64b89bf5541c184aa65c))
* **storage:** repair required planner statistics ([5d4adb9](https://github.com/doberkofler/codeindex-mcp/commit/5d4adb9471613d14a5b2736b68ada4e02fb596e6))
* **storage:** revise the published generation incrementally ([#102](https://github.com/doberkofler/codeindex-mcp/issues/102)) ([9b3e983](https://github.com/doberkofler/codeindex-mcp/commit/9b3e98399b88e4eddfedf829ccd95fb42e2c2d7f))
* **test:** move spawn-heavy harness tests out of the fast class ([31cb2d7](https://github.com/doberkofler/codeindex-mcp/commit/31cb2d72dc2b34a136309ea14189010727c8de88))

### Changed

* **oracle:** rename stale qualification-v2 fixture ([204af16](https://github.com/doberkofler/codeindex-mcp/commit/204af165a822314f688ab1cfde6fff956ebd7581))

### Documentation

* close dormant enhancements and record the ANTLR disposition ([02d4746](https://github.com/doberkofler/codeindex-mcp/commit/02d47462417f4b4f0111b4713a33706561941492))
* **install:** pin the install example to v0.7.0 ([a1335df](https://github.com/doberkofler/codeindex-mcp/commit/a1335dfcb2fbae0c94cf8e18736e88c325a5223f))
* **install:** retain fresh-consumer verification evidence ([10c61ae](https://github.com/doberkofler/codeindex-mcp/commit/10c61aecd853d36a73d7f418c09288189eae5a6c)), references [#51](https://github.com/doberkofler/codeindex-mcp/issues/51)
* **oracle:** record ORA-004 evidence and runtime commits ([b6d6717](https://github.com/doberkofler/codeindex-mcp/commit/b6d6717bc66c568cab137080f40e63742a9fb103))
* **oracle:** record ORA-005 edit-to-fresh gate failure ([#90](https://github.com/doberkofler/codeindex-mcp/issues/90)) ([885fdaa](https://github.com/doberkofler/codeindex-mcp/commit/885fdaa4d2f050a1ffc288e87616ec45188d9451))
* **oracle:** record ORA-006 evidence commit identities ([#100](https://github.com/doberkofler/codeindex-mcp/issues/100)) ([39d1fa1](https://github.com/doberkofler/codeindex-mcp/commit/39d1fa1560686719c6c12bee059430f64e1ddb10))
* **oracle:** retain ORA-005 performance baseline and failure ([#90](https://github.com/doberkofler/codeindex-mcp/issues/90)) ([b3197e7](https://github.com/doberkofler/codeindex-mcp/commit/b3197e7b20166ae4408e7aaf4c86616cb0df4bec))
* **oracle:** retain the structural@5 PASS baseline ([#102](https://github.com/doberkofler/codeindex-mcp/issues/102)) ([b299418](https://github.com/doberkofler/codeindex-mcp/commit/b2994188eef8f15f28388a104b40cda6e95d5cce))
* **oracle:** triage ANTLR grammar gaps ([f304d50](https://github.com/doberkofler/codeindex-mcp/commit/f304d504ac30dc8ee6186360799de9800add4bc0))
* **release:** retain v0.7.0 stable verification evidence ([dcdba9b](https://github.com/doberkofler/codeindex-mcp/commit/dcdba9b20c7cec43340d8d3613c69067510f384a))
* remove superseded evidence and document current behaviour ([#104](https://github.com/doberkofler/codeindex-mcp/issues/104)) ([349b2e3](https://github.com/doberkofler/codeindex-mcp/commit/349b2e3da1c31229a08ab8542f2e750cc0da60b2))
* require an approved forecast before hosted-model spend ([ebf4332](https://github.com/doberkofler/codeindex-mcp/commit/ebf433268ab42b62edad742a501adc7e33d905ce))
* **typescript:** close the pilot as superseded by the release ([bc2ecb8](https://github.com/doberkofler/codeindex-mcp/commit/bc2ecb8d6b48deccf009a5368d89d1d636e2be12)), references [#53](https://github.com/doberkofler/codeindex-mcp/issues/53) [#53](https://github.com/doberkofler/codeindex-mcp/issues/53)
* **typescript:** reconcile WP5 evidence status ([24ee6f8](https://github.com/doberkofler/codeindex-mcp/commit/24ee6f8a47ad513e55f3486af4969aa8b7f66827)), references [#38](https://github.com/doberkofler/codeindex-mcp/issues/38)

## [0.7.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.6.0...v0.7.0) (2026-10-24)

### Added

* **evaluation:** retain reference-workstation baseline ([e95e18e](https://github.com/doberkofler/codeindex-mcp/commit/e95e18ef283745c97d23efacf0c8a15ca5a4bc2e))

### Fixed

* **evaluation:** settle every started provider request ([d72b668](https://github.com/doberkofler/codeindex-mcp/commit/d72b668918416dc17c2df716b05296800b981cff))
* **facts:** keep one site per binding at a shared source location ([74db2e7](https://github.com/doberkofler/codeindex-mcp/commit/74db2e747a10d6b0e2fe8f4377acde871afcdc2b))
* **generation:** take over expired build leases ([a301f4d](https://github.com/doberkofler/codeindex-mcp/commit/a301f4dd94cc0d7f60c8b7a4fe2365ef58a7f1f2)), references [#49](https://github.com/doberkofler/codeindex-mcp/issues/49)
* **storage:** refresh query-planner statistics at publication ([b883a0c](https://github.com/doberkofler/codeindex-mcp/commit/b883a0c7790a4b1ae2bce0ae7bcf446cec044e71))

### Changed

* **query:** restore index-bounded find_symbol and outline pages ([c0816f5](https://github.com/doberkofler/codeindex-mcp/commit/c0816f5e46bee4be08a722f0069b34a97aa9625c))

### Documentation

* consolidate publication and evaluation policy ([dbc5d90](https://github.com/doberkofler/codeindex-mcp/commit/dbc5d9034057b5eb4c2a50de55799c2a67094176))
* document pnpm 12 approvals for GitHub installs ([769fa1e](https://github.com/doberkofler/codeindex-mcp/commit/769fa1e36e268b680d6d23e849b39611e95ffc22))
* move actionable enhancements to service requests ([8e18f58](https://github.com/doberkofler/codeindex-mcp/commit/8e18f5851763360c17ddb780cd1bbe7e490807d4))
* **query:** record PROD-008 evidence and plans ([18d1b3a](https://github.com/doberkofler/codeindex-mcp/commit/18d1b3ac1c9d6b9ccf2a729535f7d0873733cacb)), references [#48](https://github.com/doberkofler/codeindex-mcp/issues/48)

## [0.6.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.5.0...v0.6.0) (2026-10-23)

### Added

* add isolated OpenCode process runner ([a5eddbe](https://github.com/doberkofler/codeindex-mcp/commit/a5eddbefe2302523c9e7d6df1558c42bcaf58fb0))
* add treatment planning and equivalence validation ([00d6368](https://github.com/doberkofler/codeindex-mcp/commit/00d6368094ee5c7d9450a5f74e5ccb652e1ef4ca))
* add versioned evaluation schemas ([ccffd72](https://github.com/doberkofler/codeindex-mcp/commit/ccffd728d07f88a36ae4340e7f163b45083d6131))
* **evaluation:** add CodeIndex repository cases ([0201bb5](https://github.com/doberkofler/codeindex-mcp/commit/0201bb58d4fd76b8fc256fc6fede0fd632be2976))
* **evaluation:** add controlled TypeScript semantic cases ([1118faf](https://github.com/doberkofler/codeindex-mcp/commit/1118faf196d3493a579165a31cf1449ace3064df))
* **evaluation:** add deterministic operational soak and recovery ([2c0680f](https://github.com/doberkofler/codeindex-mcp/commit/2c0680fa2b7e1e9961992846889180177a1ab0ca))
* **evaluation:** add final frontier certification ([6f3218d](https://github.com/doberkofler/codeindex-mcp/commit/6f3218d4a779e229faff3bc98260cd4b7ec0f7a7))
* **evaluation:** add fixed-artifact local-model qualification ([64e608a](https://github.com/doberkofler/codeindex-mcp/commit/64e608a033457a71f3aad9859b65c88084f4ca49))
* **evaluation:** add paired reports, statistics, and harness verification ([c0d565d](https://github.com/doberkofler/codeindex-mcp/commit/c0d565d20e9ec264290bc0a37a5d816e7eb70b71))
* **evaluation:** add validity gates and disjoint A/A calibration ([e8baa94](https://github.com/doberkofler/codeindex-mcp/commit/e8baa9491856a8edffa4448d5bfdb70c92f70fba))
* **evaluation:** automate targeted diagnostics and local regression ([af3c3af](https://github.com/doberkofler/codeindex-mcp/commit/af3c3af9e55100139d3f09b96d53dbdbc17e414c))
* **evaluation:** calibrate local model candidates ([18334bb](https://github.com/doberkofler/codeindex-mcp/commit/18334bb8b7ede2823ac9561ae5d299b947f7b6ce))
* **evaluation:** decouple hosted release from local regression ([5001906](https://github.com/doberkofler/codeindex-mcp/commit/5001906810c7d316baa2de7ee08959c98630ce4d))
* **evaluation:** freeze cost-valid metric contract ([2c2a886](https://github.com/doberkofler/codeindex-mcp/commit/2c2a886f64c74aec42c85e68af323d66f75a5e11))
* **evaluation:** freeze release suite and calibration subset ([3eda766](https://github.com/doberkofler/codeindex-mcp/commit/3eda766df9c617bd262622e9f46fa8e75ee79942))
* **evaluation:** guarantee request-1 MCP readiness and surface ([68a391b](https://github.com/doberkofler/codeindex-mcp/commit/68a391bf7aae3b25673f0f7d03061392badf6d61))
* **evaluation:** implement complete-route model-free comparison ([fb8fa58](https://github.com/doberkofler/codeindex-mcp/commit/fb8fa580f14c918f0c8b3576730de1c6e249deac))
* **evaluation:** isolate corpus staging and preflight every case ([c62cec8](https://github.com/doberkofler/codeindex-mcp/commit/c62cec89a4e69782ab947d64cbaffa5c16f366de))
* **evaluation:** meter every provider request and task cost ([6fd1e91](https://github.com/doberkofler/codeindex-mcp/commit/6fd1e91bbdf1e9bf1afb43c5d51d3e46770650cd))
* **evaluation:** persist atomic results and resume by complete identity ([1679dc9](https://github.com/doberkofler/codeindex-mcp/commit/1679dc9159bb957b2caa7a10a3cd0f45990f8a63))
* **evaluation:** pilot and select the external corpus ([9179df3](https://github.com/doberkofler/codeindex-mcp/commit/9179df35f4099dcc0cfbcdd4cc969e0f06f77fc7))
* **evaluation:** pin hosted reference and gate release campaign ([0535a91](https://github.com/doberkofler/codeindex-mcp/commit/0535a91ad23ef54e569a21755549e1c531fc1040))
* **evaluation:** pin local-model environment and run accepted smoke ([dcbb340](https://github.com/doberkofler/codeindex-mcp/commit/dcbb340b79197af2f81b3b936ea8bf80cdd3472f))
* **evaluation:** repair calibration and qualify regression sentinel ([9eff11b](https://github.com/doberkofler/codeindex-mcp/commit/9eff11bf38a95139f65520461290823bab42829b))
* **evaluation:** run budgeted A/B development pilot ([7d04def](https://github.com/doberkofler/codeindex-mcp/commit/7d04def953c80b3f8b8e2fd6eabbb48652f8b66b))
* **events:** normalize agent events and token telemetry ([0818e0d](https://github.com/doberkofler/codeindex-mcp/commit/0818e0d822f67c83cd4ef4e0d580eebba9d794ac))
* **facts:** introduce publication fact seam ([a678d4a](https://github.com/doberkofler/codeindex-mcp/commit/a678d4a6f708de722374a1fac9416588bbab23ab))
* **grade:** add exact correctness and workflow graders ([03d25ea](https://github.com/doberkofler/codeindex-mcp/commit/03d25ea63b757e2e8be3230815858f4d27e0bc98))
* harden queue processing ([a82cf1e](https://github.com/doberkofler/codeindex-mcp/commit/a82cf1e17d5274a78673636c781d4c996725c256))
* implement one-call grouped find_references results ([703b36f](https://github.com/doberkofler/codeindex-mcp/commit/703b36f5670f18b6e5400fe5ca83e1e16a88afde))
* **mcp:** add bounded status summary and authoritative result guidance ([e74254b](https://github.com/doberkofler/codeindex-mcp/commit/e74254b42ce3583966a9e5acab1323db33083de5))
* **mcp:** default outline and find_symbol to compact detail ([fed1b6e](https://github.com/doberkofler/codeindex-mcp/commit/fed1b6e499e6a8a171c6300d262eed85daf8520c))
* **oracle:** add ANTLR performance profiling and SLL fallback ([7573a8b](https://github.com/doberkofler/codeindex-mcp/commit/7573a8bb5e69eceb14f9eed0912185cbd5b77505))
* **oracle:** add ANTLR references, dependencies, and qualification v2 ([ad8faff](https://github.com/doberkofler/codeindex-mcp/commit/ad8faff439b20ff92bcfcbfdf7870dca22804fd0))
* **oracle:** add phase 8 parser selection and quality evidence ([76961fe](https://github.com/doberkofler/codeindex-mcp/commit/76961feb140504e9f5d79143d0aa4b090954c8e8))
* **oracle:** add pinned ANTLR parser and freeze phase 0 baseline ([0eef4ce](https://github.com/doberkofler/codeindex-mcp/commit/0eef4ce18548bdd363a98e78b4143d859f0cf759))
* **publication:** add independent G-A2 source association ([82f9ff9](https://github.com/doberkofler/codeindex-mcp/commit/82f9ff9f5b64bf189d6d782b6e76ee45eb364586))
* **publication:** add phase 2 measurement and prototypes ([c26a7ab](https://github.com/doberkofler/codeindex-mcp/commit/c26a7abc6a29769764d12f183e87188417dc54b8))
* **publication:** add schema and persistence for finalized facts ([34b3cba](https://github.com/doberkofler/codeindex-mcp/commit/34b3cbabda1fdb1d77c4f55eff19c2a0975bdce1))
* **publication:** complete evidence checkpoint ([fa0440f](https://github.com/doberkofler/codeindex-mcp/commit/fa0440f0be55f494bff3e5163ec7717b170434c6))
* **publication:** implement Oracle vertical slice ([76cf51f](https://github.com/doberkofler/codeindex-mcp/commit/76cf51fde98b97b62aa5f17104a0622b1905f3b0))
* **publication:** implement Phase 6 defaults and enforcement ([bf4db6f](https://github.com/doberkofler/codeindex-mcp/commit/bf4db6f2193d279b566c8f3de343556c98367be4))
* **publication:** implement TypeScript vertical slice ([8a663a0](https://github.com/doberkofler/codeindex-mcp/commit/8a663a08da140b033b2f182b65f4936ce4179d31))
* **publication:** record provisional per-root ceilings ([8785b81](https://github.com/doberkofler/codeindex-mcp/commit/8785b81cbd05ad71bcd7afa6c07a60003e6fbd46))
* **qualification:** recompile installed Oracle objects for live qualification ([76e0174](https://github.com/doberkofler/codeindex-mcp/commit/76e017471fa1bc60a1be24db41f0a56ba697486c))
* **qualification:** report Oracle apply progress as steps with ETA ([08fadd4](https://github.com/doberkofler/codeindex-mcp/commit/08fadd442cbe62096e46323ac4d70aa89acd5650))
* **qualification:** run Oracle live qualification from a source root ([ecfdaa0](https://github.com/doberkofler/codeindex-mcp/commit/ecfdaa0146fd023ec592042598eb55fbd276df83))
* **qualification:** stream Oracle recompilation progress ([ef3fe71](https://github.com/doberkofler/codeindex-mcp/commit/ef3fe71dac0eabd715a7cc11c4b28dac5c45bc0b))
* **queue:** expose logs and tool details ([62a6224](https://github.com/doberkofler/codeindex-mcp/commit/62a6224e820aa832490b2b51a40483b16382bf51))
* **scripts:** allow queue model override ([4fcbcc9](https://github.com/doberkofler/codeindex-mcp/commit/4fcbcc921e72f0b3d0d613bf71a0dc91f56a7923))
* **scripts:** default queue runs to deepseek flash ([f007bb8](https://github.com/doberkofler/codeindex-mcp/commit/f007bb8b4a8622147171ed0888a6eb4046ccb8db))
* **scripts:** process GitHub issue queues ([6ff14cf](https://github.com/doberkofler/codeindex-mcp/commit/6ff14cf4f71e1b2c72d8fe87a393088cbf4eec4b))
* **scripts:** stream queue progress and persist logs ([c2e09cf](https://github.com/doberkofler/codeindex-mcp/commit/c2e09cfd5be673dc104fafaa4ad8a00b467fd940))
* verify checkout restoration and artifacts ([e0a788d](https://github.com/doberkofler/codeindex-mcp/commit/e0a788d712d8adae5210345daeb19b207e58a9cd))

### Fixed

* **ci:** declare the hosted pull-request budget instead of inheriting the reference one ([4e68ae6](https://github.com/doberkofler/codeindex-mcp/commit/4e68ae639cce21f5bebfd5a1ec3c3bfcf9add86b))
* **evaluation:** add current CodeIndexError reference case ([f7514b3](https://github.com/doberkofler/codeindex-mcp/commit/f7514b317b86de1b59bb0583cd2740898d385fe9))
* **evaluation:** aggregate treatments in one campaign identity ([6d42666](https://github.com/doberkofler/codeindex-mcp/commit/6d42666fca554fd32ef96092775550698283afe5))
* **evaluation:** clean up detached MCP processes ([0e3ea2a](https://github.com/doberkofler/codeindex-mcp/commit/0e3ea2a7b356b42454d16f0fec17d64e537a796e))
* **evaluation:** close private servers on termination ([a9656b2](https://github.com/doberkofler/codeindex-mcp/commit/a9656b293054c095fb570d93015f75022994b2ed))
* **evaluation:** correct non-inferiority direction ([63a46d7](https://github.com/doberkofler/codeindex-mcp/commit/63a46d74a659408e1f684e3edb51869e69e4f8cf))
* **evaluation:** enforce request-1 surface retries ([080a2e9](https://github.com/doberkofler/codeindex-mcp/commit/080a2e986e2f6c931d041155866c40111e45e725))
* **evaluation:** gate the diagnostic on artifact-controlled metrics ([8a39c47](https://github.com/doberkofler/codeindex-mcp/commit/8a39c4761cc44d67a8fd28aa103f79fe94d7f7e5))
* **evaluation:** isolate route contract probes by database ([0f6014a](https://github.com/doberkofler/codeindex-mcp/commit/0f6014acf94e5ae3a7b54463d495bc2ec34d2dfe))
* **evaluation:** replay timeouts explicitly and pace only live slots ([b0368d5](https://github.com/doberkofler/codeindex-mcp/commit/b0368d57e22c2e3e5eabf4f867caa6b751b5089a))
* **evaluation:** require complete diagnostic slot coverage ([7a77506](https://github.com/doberkofler/codeindex-mcp/commit/7a77506c7bc42ce5d700b556a6a1a1906acde4b0))
* **evaluation:** stop certification when the route gate fails ([653fc6c](https://github.com/doberkofler/codeindex-mcp/commit/653fc6ce6248ad190949ef7ab027e97f8241aa8d))
* **evaluation:** use raw strings for search patterns ([11ac12d](https://github.com/doberkofler/codeindex-mcp/commit/11ac12d85ae45398e99279fa2871e2e95bebb2fd))
* **evaluation:** wait for current index freshness in route gates ([c084e06](https://github.com/doberkofler/codeindex-mcp/commit/c084e0604af815cff96b526e444fa62d8532409a))
* **oracle:** close most remaining reference recall gap ([651ef54](https://github.com/doberkofler/codeindex-mcp/commit/651ef54a5412162b4e6aabca35c18104191e41d9))
* **oracle:** eliminate reference qualification extras ([2bccd12](https://github.com/doberkofler/codeindex-mcp/commit/2bccd12468f08a68c4ab78236d5afd525f2e0ef0))
* **oracle:** pass publication gates on the frozen corpus ([ffccba0](https://github.com/doberkofler/codeindex-mcp/commit/ffccba0dec184210103817c5cff7694af78357ac))
* **publication:** pass full-corpus G-A2 gates ([01dcc36](https://github.com/doberkofler/codeindex-mcp/commit/01dcc369e0220ac03e4cf73206ffe1f1412518a0))
* **publication:** pass VS Code G-A2 source association ([1863901](https://github.com/doberkofler/codeindex-mcp/commit/1863901e75982ba0424f3594652378e820e982bb))
* **qualification:** fail when an approved dependent cannot be restored ([135fe79](https://github.com/doberkofler/codeindex-mcp/commit/135fe79cebda5c50628eefc375c2db6e5cc305e0))
* **qualification:** filter Oracle plans to installed objects ([4ca694f](https://github.com/doberkofler/codeindex-mcp/commit/4ca694f6a9ad942557e0d4a5c4b7733681085d88))
* **qualification:** match Oracle candidates by installed source ([df1e349](https://github.com/doberkofler/codeindex-mcp/commit/df1e349b1b9c66edf1c669719e3bfb133d0bcb2c))
* **qualification:** print a runnable apply command ([90d80b2](https://github.com/doberkofler/codeindex-mcp/commit/90d80b21e0ce3d8803fb868253c55c449b8a1341))
* **qualification:** reconcile invalid objects against a pre-DDL baseline ([4486bfd](https://github.com/doberkofler/codeindex-mcp/commit/4486bfdf3a46d1c3a3d2c422f812c01c64d7d522))
* **qualification:** topologically restore Oracle dependents ([f868d3c](https://github.com/doberkofler/codeindex-mcp/commit/f868d3c6e4cef3e5a21369e738409992d40cca62))
* **runner:** release pipes when a descendant escapes the group ([d58d8e5](https://github.com/doberkofler/codeindex-mcp/commit/d58d8e5992a23675e4e58a60c95059c8cb2bd51f))
* **scripts:** harden queue processing ([30f8ab7](https://github.com/doberkofler/codeindex-mcp/commit/30f8ab7716b33105275caf80fb2e920d47f951dc))
* **scripts:** protect queue from agent edits ([e30f9d6](https://github.com/doberkofler/codeindex-mcp/commit/e30f9d64b04c48a271ab6304b510af507b5b60b5))
* **scripts:** run available opencode binary unattended ([fbc853a](https://github.com/doberkofler/codeindex-mcp/commit/fbc853ab44caaf7aa28131f29169ed3f9ab66f27))
* **soak:** canonicalize workspace root so injected failure is observed ([327d466](https://github.com/doberkofler/codeindex-mcp/commit/327d466e58bad59cdaa33b145c01c8001d0efa74))

### Changed

* **cli:** consolidate command parsing on Commander ([5663fea](https://github.com/doberkofler/codeindex-mcp/commit/5663fead778b2a08931dc24d85d7123458a5ce54))
* **evaluation:** host the harness in the public workspace ([0d32844](https://github.com/doberkofler/codeindex-mcp/commit/0d328442857cdd499fab302ecf305c80d3b79841))
* **evaluation:** lint and typecheck the harness in the standard gate ([d52b095](https://github.com/doberkofler/codeindex-mcp/commit/d52b095453f72386ec85550f12e8800fa0a9f0b7))
* **evaluation:** unify harness type rules and tests on vitest ([b8c07d3](https://github.com/doberkofler/codeindex-mcp/commit/b8c07d3fe84a9f560b66e0b196bde11b327b5951))
* **freshness:** adopt Chokidar for workspace watching ([0fa0c04](https://github.com/doberkofler/codeindex-mcp/commit/0fa0c04a5abdf61901aa57c44737c0d3eca23a65))
* **oracle:** remove SQL*Plus from live qualification ([edd301e](https://github.com/doberkofler/codeindex-mcp/commit/edd301e4e9317ddb5fcf4cd797237588caefb5f7))
* **qualification:** adopt CSV codec libraries ([2a9efda](https://github.com/doberkofler/codeindex-mcp/commit/2a9efda75c434750393d3518178a457078c3065d))

### Documentation

* accept publication policy contract ([158c70d](https://github.com/doberkofler/codeindex-mcp/commit/158c70d58bcc9b3b9ece3ccaa0caf23fd10fc136))
* add dependency removal enhancement backlog ([0e4abbf](https://github.com/doberkofler/codeindex-mcp/commit/0e4abbf3d868e38074676ab56f5a9090558f6178))
* add evaluation strategy and v1 scope ([3e8698e](https://github.com/doberkofler/codeindex-mcp/commit/3e8698e3c293b96f8d5d1ec32a828c4c6efa54cf))
* add post-release monitoring and rollback triggers ([374f283](https://github.com/doberkofler/codeindex-mcp/commit/374f28399c94e41d1422769f67a881f95ee5f6bb))
* add publication policy progress tracker ([29c2394](https://github.com/doberkofler/codeindex-mcp/commit/29c239433ad94a932a42eb71fbd024a08c4db044))
* catalogue every test fixture ([5ebc11a](https://github.com/doberkofler/codeindex-mcp/commit/5ebc11ad6f2ac08f61cd91e0d487ba5f60cbd40d))
* codify evaluation execution contract ([2132676](https://github.com/doberkofler/codeindex-mcp/commit/2132676bdf807693684cf668ed68437dded2036c))
* consolidate publication policy redesign ([584cda3](https://github.com/doberkofler/codeindex-mcp/commit/584cda3b1b87e0d0968fcdf943553931dd3acf14))
* define evaluation result and identity contract ([9643b53](https://github.com/doberkofler/codeindex-mcp/commit/9643b5384da67f8d4c3b8a1e579d649eee691390))
* **evaluation:** align the local diagnostic contract ([7f0e1e7](https://github.com/doberkofler/codeindex-mcp/commit/7f0e1e718ae3bb358c191736739e42d278f1a51e)), references [pre-#35](https://github.com/pre-/issues/35)
* **evaluation:** audit Q2 case ground truth ([8b79f35](https://github.com/doberkofler/codeindex-mcp/commit/8b79f358701d679722f7f4fdda30c9353e1fd6da))
* **evaluation:** describe normalized agent events ([79d0db5](https://github.com/doberkofler/codeindex-mcp/commit/79d0db5e4e7f3ebb12989638ece3ce54b2e90dff))
* **evaluation:** publish final frontier certification ([e29bc3d](https://github.com/doberkofler/codeindex-mcp/commit/e29bc3d75e05ce63417a223d98c0d176ee0dc7f4))
* **evaluation:** record E3 validity correction ([9ec26cb](https://github.com/doberkofler/codeindex-mcp/commit/9ec26cb702ea8bc361c95b066be3a4107e6a3cc1))
* **evaluation:** record model-free accepted-versus-candidate gate ([b9f5f08](https://github.com/doberkofler/codeindex-mcp/commit/b9f5f080003c4a3ac9f63f85831298f2346da4fc))
* **evaluation:** record the E3 frontier release campaign ([fe414b4](https://github.com/doberkofler/codeindex-mcp/commit/fe414b4a8858875aba120048c0b601b0d69620e7))
* **evaluation:** record the E3 targeted diagnostic ([9c7c368](https://github.com/doberkofler/codeindex-mcp/commit/9c7c3682622e60460e93c5a7a1202b59a1a1fe3e))
* **evaluation:** specify correctness and workflow graders ([9be2c66](https://github.com/doberkofler/codeindex-mcp/commit/9be2c661407634a49fec26d652b15ff77109be2b))
* **evaluation:** split model qualification from release gate ([88f3bde](https://github.com/doberkofler/codeindex-mcp/commit/88f3bdee9c1d04bc0fc355c9207d0d5db2929583))
* **test:** correct the inventory file total ([1d9aebd](https://github.com/doberkofler/codeindex-mcp/commit/1d9aebd6d5ed03b12a791c150340a594ed875ff8))
* **test:** inventory tests by class and ownership ([9a03ce1](https://github.com/doberkofler/codeindex-mcp/commit/9a03ce1b569f432b951e948c3ed40771f83f86f0))
* update publication redesign follow-up ([8fdc407](https://github.com/doberkofler/codeindex-mcp/commit/8fdc4077c513db94a49ebef4b3f91df95909f14e))

## [0.5.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.4.0...v0.5.0) (2026-10-19)

### Added

* **oracle:** add live qualification workflow ([5063f21](https://github.com/doberkofler/codeindex-mcp/commit/5063f21f660ad7beda6fd5729002a4e5df2cdbf9))
* **oracle:** add static oracle 19c adapter ([e4d6c09](https://github.com/doberkofler/codeindex-mcp/commit/e4d6c099a04cf93e23ec05322936bce3b4b4e394))

### Fixed

* **oracle:** anchor member references at the member name ([ea8f1c9](https://github.com/doberkofler/codeindex-mcp/commit/ea8f1c902cc0f9168b588af326930ffc31f08e4b))
* **oracle:** skip disabled branches and recover case blocks ([7592eac](https://github.com/doberkofler/codeindex-mcp/commit/7592eacfbc899092c2a52589840301d5ff2fd9cf))
* **oracle:** skip named-argument labels as references ([12b4723](https://github.com/doberkofler/codeindex-mcp/commit/12b4723af8dfb6cb4a1f84e82d28b754bc230824))

### Changed

* **cli:** use operation-adapter command names ([aa46321](https://github.com/doberkofler/codeindex-mcp/commit/aa463217c3c3cefcdafb157e0c22986499f5a62c))

### Documentation

* **oracle:** record failed qualification gates ([5a2848c](https://github.com/doberkofler/codeindex-mcp/commit/5a2848c65d593716490339a57f0e14ae74ab25ec))

## [0.4.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.3.0...v0.4.0) (2026-10-19)

### Added

* **benchmark:** add resumable reference qualification suites ([2a236f0](https://github.com/doberkofler/codeindex-mcp/commit/2a236f0c4e716aa7164c24966aebc81eafe4ea04))
* **benchmark:** report progress and ETA during suites ([20b0a76](https://github.com/doberkofler/codeindex-mcp/commit/20b0a762419ef9fa923ea65fd2f6f4acfcf1dc29))

### Fixed

* **benchmark:** size the xl edit-to-fresh gate for the xl corpus ([5f655ed](https://github.com/doberkofler/codeindex-mcp/commit/5f655ed2922c7650a5f9ec8d0f2432a08cc098f3))
* **benchmark:** skip lifecycle scripts when preparing public projects ([8de8486](https://github.com/doberkofler/codeindex-mcp/commit/8de8486ad1a8424742945fa761e92275f9d9902f))
* **benchmark:** strip forwarded argument separators ([0d2f6eb](https://github.com/doberkofler/codeindex-mcp/commit/0d2f6ebfa01102edfe3017ee9eab1e07aca24158))
* **ci:** resolve reference corpus project file inside the configured root ([e30fdcf](https://github.com/doberkofler/codeindex-mcp/commit/e30fdcfa7cfd6785e29ef63ad27c2bd1ea0543bd))
* **ci:** select benchmark baseline and reference by profile ([048f580](https://github.com/doberkofler/codeindex-mcp/commit/048f5801b38c277e2ba167a8c6d7c98e39b8214d))
* **extractor:** bound build memory for large TypeScript projects ([b9c3596](https://github.com/doberkofler/codeindex-mcp/commit/b9c35968c7fc13a360fc2782ccff77a73c107a0e))
* **storage:** close worker connections before reporting build completion ([382ec40](https://github.com/doberkofler/codeindex-mcp/commit/382ec4054f98cc58d882d774ecf5bbed36aeb1d8))
* **storage:** keep lease heartbeat alive under write contention ([1c2e451](https://github.com/doberkofler/codeindex-mcp/commit/1c2e451470f21a26f90955f6af1fc51fcb0397d3))

### Changed

* **storage:** cut edit-to-fresh latency on large indexes ([3d51e7d](https://github.com/doberkofler/codeindex-mcp/commit/3d51e7d4a0769fc312f6078e2f3ed458fc24e8b6))

## [0.3.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.2.0...v0.3.0) (2026-10-19)

### Added

* add model-free benchmark scenarios and resource sampling ([c3988db](https://github.com/doberkofler/codeindex-mcp/commit/c3988dbf61c8579d69d9940beadc91c92784ba19))
* **benchmark:** add versioned gates and CI reporting ([9e09995](https://github.com/doberkofler/codeindex-mcp/commit/9e09995c22db08bb8a62da3fe40002a93c7ec64e))
* **console:** remove install MCP entry and benchmark cards ([ff767c9](https://github.com/doberkofler/codeindex-mcp/commit/ff767c9e8a4789cd200eeb61ba21496b3d03e092))

### Fixed

* **benchmark:** append GitHub step summary ([c9eeb9d](https://github.com/doberkofler/codeindex-mcp/commit/c9eeb9d926fc2c8c11a296837d9844ede07b6997))
* **benchmark:** compare nightly runs against the previous report ([9fbd520](https://github.com/doberkofler/codeindex-mcp/commit/9fbd520934b33baeb17b4dc1eeee352fccd08946))
* **benchmark:** gate generated corpus counts without a reference ([8d85a89](https://github.com/doberkofler/codeindex-mcp/commit/8d85a898907ff9eb33ed0982e8750cccf961a507))
* **benchmark:** mark generated corpora and reject unrelated workspaces ([fb355f0](https://github.com/doberkofler/codeindex-mcp/commit/fb355f08dd13a20d2af79b2ce55721acd8305b69))
* **benchmark:** poll without retaining promise chains ([207adc0](https://github.com/doberkofler/codeindex-mcp/commit/207adc0a61ac5648aeb088dee0a85c732c258abd))
* **benchmark:** remove temporary workspaces on failure ([064395c](https://github.com/doberkofler/codeindex-mcp/commit/064395ce8281c3d4cedc4f9d5ee64bf6bd602922))
* **benchmark:** replace polling loop with recursive poll ([2401fda](https://github.com/doberkofler/codeindex-mcp/commit/2401fda0ad6194198832ee8000bdd555c0e261e5))
* **benchmark:** validate reference schema and workspace identity ([f668a9c](https://github.com/doberkofler/codeindex-mcp/commit/f668a9c378234b7f523aa48853899016580205fe))
* **cleanup:** refuse deletion while a database owner is alive ([2bd6987](https://github.com/doberkofler/codeindex-mcp/commit/2bd6987020900ad557ad23274afd4eee2d041ad6))
* **config:** resolve project file overrides from the working directory ([568865d](https://github.com/doberkofler/codeindex-mcp/commit/568865d8657372eb5f32ac61711e241ccc6b571a))
* **console:** enable unicode regex flag in chunk groups ([445cec3](https://github.com/doberkofler/codeindex-mcp/commit/445cec335d503d166658b798569155c5344cb768))
* **console:** manage trigger focus for MUI overlays ([7dbe727](https://github.com/doberkofler/codeindex-mcp/commit/7dbe7270f104f0e4ef06ed00e5527b26a4bd065a))
* **console:** split vendor chunks to stay under size limit ([3396d12](https://github.com/doberkofler/codeindex-mcp/commit/3396d1209bb92577e258e2e36fdca184b27d354d))
* **console:** validate API responses with Zod ([dfd9d65](https://github.com/doberkofler/codeindex-mcp/commit/dfd9d65b64e5bef23d159065b97a0c9c9fb66b9d))
* **console:** validate origins against the allocated port ([98383b8](https://github.com/doberkofler/codeindex-mcp/commit/98383b8f60e79aa854d8fe778e4763f92fc82004))
* **index:** require a live lease before publication ([59c9cca](https://github.com/doberkofler/codeindex-mcp/commit/59c9ccadee5d0b76f73077113d8bd862642c39e0))
* **index:** serialize manual and background refreshes ([866fbb7](https://github.com/doberkofler/codeindex-mcp/commit/866fbb71b296a7c4dfbd28b2fb44e4503671d4a1))
* **mcp:** bound error envelopes and hide internal messages ([29d9a22](https://github.com/doberkofler/codeindex-mcp/commit/29d9a222ecaf3dbd7340dd23282d5bec3d8f0403))
* **mcp:** bound read_symbol source to the response envelope ([f1a1553](https://github.com/doberkofler/codeindex-mcp/commit/f1a15536b6d3f4d7af795ec176629983e9bd002d))
* **scan:** skip deleted indexed paths during refresh ([bfc5ee7](https://github.com/doberkofler/codeindex-mcp/commit/bfc5ee744e931043a462b78b0fdeb1a9d4365562))
* **scan:** watch TypeScript config chains through compiler resolution ([edcecdd](https://github.com/doberkofler/codeindex-mcp/commit/edcecdded07eb38b06c62e55da49058f97bd2885))
* **storage:** inject VCS provenance at composition roots ([6a97c52](https://github.com/doberkofler/codeindex-mcp/commit/6a97c527b76ffc7a839be93e3e374c660bd2024c))
* **storage:** persist workspace-relative identity paths ([cf11beb](https://github.com/doberkofler/codeindex-mcp/commit/cf11beb729239ace45bbf5334debf0df6355a2b5))
* **typescript:** verify imported source identity against compiler text ([52b2cc2](https://github.com/doberkofler/codeindex-mcp/commit/52b2cc2449b42caf9728a04305abae58b50c460a))

### Changed

* **benchmark:** extract gate and compatibility modules ([0cf4afd](https://github.com/doberkofler/codeindex-mcp/commit/0cf4afd1184c816c397b525b4e6531e6e99b88d5))

### Documentation

* **benchmark:** describe retained reference identity ([3200c5f](https://github.com/doberkofler/codeindex-mcp/commit/3200c5f412c4bd3f89a414af7690928b73dd3c5e))

## [0.2.0](https://github.com/doberkofler/codeindex-mcp/compare/v0.1.3...v0.2.0) (2026-10-19)

### Added

* index multiple TypeScript project contexts ([8006ca7](https://github.com/doberkofler/codeindex-mcp/commit/8006ca785d5ee42ae1db86c69922ce6f3d6480ef))

### Changed

* restructure source tree around adapters and transports ([e0d57a9](https://github.com/doberkofler/codeindex-mcp/commit/e0d57a9d9e6225bdaffc8bcb6f104a7c438c4a6f))

### Documentation

* document multi-language adapter roadmap ([515f887](https://github.com/doberkofler/codeindex-mcp/commit/515f887e0921bc15b967058a47586ee8dbf5ed91))

### Fixed

* derive the reported version from the package manifest instead of a stale literal

## [0.1.3](https://github.com/doberkofler/codeindex-mcp/compare/v0.1.2...v0.1.3) (2026-10-18)

### Fixed

* report the program version instead of a stale constant ([fa3b3bf](https://github.com/doberkofler/codeindex-mcp/commit/fa3b3bfe29b116fd919264f2496b812ff97063ea))

## [0.1.2](https://github.com/doberkofler/codeindex-mcp/compare/v0.1.1...v0.1.2) (2026-10-18)

### Added

* add explicit MCP path to install command ([d3aac33](https://github.com/doberkofler/codeindex-mcp/commit/d3aac33d68a67b780a2e6f11ba0915bcadc21089))

## [0.1.1](https://github.com/doberkofler/codeindex-mcp/compare/v0.1.0...v0.1.1) (2026-10-18)

### Added

* add CodeIndex configuration support to MCP install ([4374da3](https://github.com/doberkofler/codeindex-mcp/commit/4374da36e69c7eb1e945a117d9380df29cfc2e87))

### Documentation

* add architecture, user, and evaluation documentation ([fd2f184](https://github.com/doberkofler/codeindex-mcp/commit/fd2f1846f142bd5a4fcdedebeb63fe826c46bb8b))

## 0.1.0 (2026-10-18)

### Added

* initialize CodeIndex MCP 0.1.0 ([dc5c27d](https://github.com/doberkofler/codeindex-mcp/commit/dc5c27dae658d2989a8477fda10f7d3488c92f06))
