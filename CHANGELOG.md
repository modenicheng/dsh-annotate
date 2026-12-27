# Changelog

## [1.2.2](https://github.com/modenicheng/dsh-annotate/compare/v1.2.1...v1.2.2) (2026-12-27)


### Bug Fixes

* **extension:** give icons and the import drop zone their a11y marks ([7b53c3c](https://github.com/modenicheng/dsh-annotate/commit/7b53c3c0c9438b0e5dd716b2a68dc79408e88989))


### CI

* **compat:** move the DSH 0.4.0 leg from alpha.1 to 0.4.0-rc.1 ([d43941e](https://github.com/modenicheng/dsh-annotate/commit/d43941e76e068cd9123b7606ff4cf1d2a191e9e6))
* **compat:** move the DSH 0.4.0 leg from alpha.1 to 0.4.0-rc.1 ([5a79528](https://github.com/modenicheng/dsh-annotate/commit/5a79528bf9cd4e9eb84fa98810572d9666cc19c9))
* **deps:** bump actions/checkout in / ([a4b0a39](https://github.com/modenicheng/dsh-annotate/commit/a4b0a399a7a8f9593e9d31c5379fd58fc145a61f))
* **deps:** bump actions/setup-node in / ([e26443e](https://github.com/modenicheng/dsh-annotate/commit/e26443e1ca85247e84ca8f5668af2453517ac76e))
* **deps:** bump actions/setup-node in / ([4e89e1a](https://github.com/modenicheng/dsh-annotate/commit/4e89e1a30b1fb83aae0a4cda580cb71a50298620))
* **deps:** bump googleapis/release-please-action in / ([c9c202f](https://github.com/modenicheng/dsh-annotate/commit/c9c202f97a1d8516f0aa59cc7512783206b4b05e))
* **deps:** bump pnpm/action-setup in / ([6bbe85f](https://github.com/modenicheng/dsh-annotate/commit/6bbe85f2c6adfdb12c7c3b99a9b0592d66ef931e))
* **deps:** bump pnpm/action-setup in / ([15387af](https://github.com/modenicheng/dsh-annotate/commit/15387af23c7c1a8b581a1acc22ffccbff593f010))


### Internal

* **deps:** bump the npm-minor-patch group across 1 directory with 2 updates ([fc7f82a](https://github.com/modenicheng/dsh-annotate/commit/fc7f82a8303cf703eb75d637e1cef91f6a7b88c2))
* **deps:** bump the npm-minor-patch group across 1 directory with 2 updates ([aaf3b59](https://github.com/modenicheng/dsh-annotate/commit/aaf3b591b0f7d6107a8e7671f7a5e8638d46e45c))
* **lint:** migrate biome config and DETAIL.md to Biome 2.6 ([29cd89d](https://github.com/modenicheng/dsh-annotate/commit/29cd89d207fc88e8d7f4c8f5c899b7801dabf6aa))

## [1.2.1](https://github.com/modenicheng/dsh-annotate/compare/v1.2.0...v1.2.1) (2026-12-26)


### Bug Fixes

* **plugin:** adapt to DSH 0.4 alpha host interfaces ([2f2c6cf](https://github.com/modenicheng/dsh-annotate/commit/2f2c6cf2e585ea5f01f76ab4fb333b7a5a05b273))
* **plugin:** adapt to DSH 0.4 alpha host interfaces ([23a8d3c](https://github.com/modenicheng/dsh-annotate/commit/23a8d3c4e34b6860afe77e4395b2534fccbabd1b))
* **release:** make dry_run build and verify without uploading ([f822414](https://github.com/modenicheng/dsh-annotate/commit/f822414a5e5dd643f4f03f5fcf97a92ebc9025cb))


### Documentation

* document branch rulesets and required checks ([3e6f41b](https://github.com/modenicheng/dsh-annotate/commit/3e6f41bfb4e67859d039eb46b81e8410a557fba1))
* document the CI/CD pipeline upgrades ([8dfa8b3](https://github.com/modenicheng/dsh-annotate/commit/8dfa8b3e96516ab4f57c360556c2540b840da431))
* **plugin:** describe default workspace identity lookup ([f1fab86](https://github.com/modenicheng/dsh-annotate/commit/f1fab863cc9f584365da04efbbde10b14cca769c))


### CI

* add CodeQL and main-only DSH compat smoke ([660fa9a](https://github.com/modenicheng/dsh-annotate/commit/660fa9a1b49117c4654382727581844456a4450f))
* **deps:** add Dependabot and dependency security checks ([aaf2305](https://github.com/modenicheng/dsh-annotate/commit/aaf2305173d05e1f87462c47b87cb9fa3031b952))
* **release:** lint and format the draft build ([b37b4eb](https://github.com/modenicheng/dsh-annotate/commit/b37b4eb43bed8d31f3610b3750b9f803c39dbb73))
* **release:** remove the redundant release approval ([2387cfb](https://github.com/modenicheng/dsh-annotate/commit/2387cfb44f088660dcbd2f9359ad584c2bc36d34))
* simplify release approval and add dependency/static checks ([45d7fb9](https://github.com/modenicheng/dsh-annotate/commit/45d7fb9c6210b2c7331ea78e89b9837d4dbc0acf))

## [1.2.0](https://github.com/modenicheng/dsh-annotate/compare/v1.1.1...v1.2.0) (2026-12-19)


### Features

* **plugin:** word the hover card through the Client locale registry ([59048a2](https://github.com/modenicheng/dsh-annotate/commit/59048a2bb0ff29811bd16ec1dead89b917abaf73))
* **scripts:** check the extension Origin against a running host ([58f84dc](https://github.com/modenicheng/dsh-annotate/commit/58f84dcf84d71ef08177113f390fb2303fd612d9))


### Bug Fixes

* **ci:** grant the release draft call the id-token its called jobs declare ([06c72f7](https://github.com/modenicheng/dsh-annotate/commit/06c72f71d7054e30bbb606c7ab8790dc222f8cb3))
* **client:** read DSH theme palette from body ([53d859a](https://github.com/modenicheng/dsh-annotate/commit/53d859ac64ede055e543aa0442d0ab6e118edfac))
* **extension:** a deferred crop no longer holds back ready annotations ([f1e4598](https://github.com/modenicheng/dsh-annotate/commit/f1e4598af6d78cb91d18c0086d39609bdc446929))
* **extension:** a superseded or withdrawn pick is not revived while it chooses its tab ([c553e63](https://github.com/modenicheng/dsh-annotate/commit/c553e63406837b9c78580e4964787fdbef469a88))
* **extension:** detect SPA navigation without patching history from the isolated world ([cb15abd](https://github.com/modenicheng/dsh-annotate/commit/cb15abdb3fd79fdefd788ce8f7b3addf037ddcdd))
* **extension:** do not retry a crop the browser refuses for lack of permission ([412c731](https://github.com/modenicheng/dsh-annotate/commit/412c731ade31277fd6b36185cbbea8f6db02cdc1))
* **extension:** ignore stale directory listings ([2149e63](https://github.com/modenicheng/dsh-annotate/commit/2149e6341f741d09d258ad0863b0be7843fd7b45))
* **extension:** keep MAIN-world scripts out of repair reinjection ([1ac31c5](https://github.com/modenicheng/dsh-annotate/commit/1ac31c5732d4eee8d8f9e61d2a0345121fcf1cf9))
* **extension:** keep the HTTP status when a locator port answers a non-JSON body ([8edb415](https://github.com/modenicheng/dsh-annotate/commit/8edb4153b05e8dd47f6e76776d7d6e61ee4f61a6))
* **extension:** re-attach the mutation observer after body replacement ([046f0f6](https://github.com/modenicheng/dsh-annotate/commit/046f0f67a8e7c1a6a3469f1b8c3f2b62f244df04))
* **extension:** refuse late crops from a different document ([ecc8638](https://github.com/modenicheng/dsh-annotate/commit/ecc86382fda89c51ca91a10f0be0d5e31a854083))
* **hooks:** let merge and revert commits through commit-msg ([b20039a](https://github.com/modenicheng/dsh-annotate/commit/b20039ad71d6ee3c81a51b32cbf5ec11f0722f7c))
* **plugin:** admit extension-facing routes past the DSH 0.3 webserver fence ([107b19c](https://github.com/modenicheng/dsh-annotate/commit/107b19c6e45a1d1446c3919a1210874670987869))
* **plugin:** await the store flush on shutdown ([56b6f74](https://github.com/modenicheng/dsh-annotate/commit/56b6f74dc070d2e9f7aad4d6f39a362ebb7d2b04))
* **plugin:** check the attachment service for the method being called ([c27e3f2](https://github.com/modenicheng/dsh-annotate/commit/c27e3f21e85e048ae62e7db4af6503b09d07dd62))
* **plugin:** keep seq monotonic across compaction ([677198a](https://github.com/modenicheng/dsh-annotate/commit/677198a7bf45fb3f8183daa2c67c5420288dd6f3))
* **plugin:** keep the host alive when the annotation store write fails ([078eb18](https://github.com/modenicheng/dsh-annotate/commit/078eb18c063e39600ff4b2d04a98d2c21c7b4f4d))
* **plugin:** retry a failed annotation read after thirty seconds ([aad7756](https://github.com/modenicheng/dsh-annotate/commit/aad77569139b8528979b90a90d945fec1fd005c3))
* **plugin:** serialize queue pulls and guard the draft write by revision ([5a92875](https://github.com/modenicheng/dsh-annotate/commit/5a92875e42781c47e11070bc2de07de4ca19c7b7))
* **plugin:** snapshot deleteWhere inside the serialized section ([f747bce](https://github.com/modenicheng/dsh-annotate/commit/f747bce580c79358513b3ff6cbd6915e4a7c4a40))
* **plugin:** stop annotate_clear from deleting what deleteWhere removed ([8c0f0fc](https://github.com/modenicheng/dsh-annotate/commit/8c0f0fce6630d2b9a2c3d8406fe1498a0928cfc5))
* **plugin:** strip host fields from tool broadcasts ([6dc3dfd](https://github.com/modenicheng/dsh-annotate/commit/6dc3dfd804028a00e925743bc06efa79c31138bf))
* **plugin:** support DSH 0.3.0-rc.2 ([f8bc732](https://github.com/modenicheng/dsh-annotate/commit/f8bc732e4c14d6e5e1ad8c428bfcd77b74f6c13d))
* **plugin:** use Connection.admit for page-route admission ([3adf538](https://github.com/modenicheng/dsh-annotate/commit/3adf5386dc76fd5ed2a389ed733809d587eee94b))
* **protocol:** align the frame budget with the bridge maxPayload ([6ff2388](https://github.com/modenicheng/dsh-annotate/commit/6ff2388e66a505cc3d838e1215070aafb346f8c2))
* **protocol:** enforce comment, id and anchor bounds on mutate ([877951c](https://github.com/modenicheng/dsh-annotate/commit/877951cece7f75b753ba272020b5a0765ebc885b))
* **protocol:** validate server frame payloads ([f714c39](https://github.com/modenicheng/dsh-annotate/commit/f714c39dd129ac4cd6d1c155b09fc1720bdc07c2))
* **scripts:** package the extension from a whitelist ([15c823c](https://github.com/modenicheng/dsh-annotate/commit/15c823c1686878512caac571602f4f9107d02e4f))
* **scripts:** parse syntax in-process when vm modules are available ([f546524](https://github.com/modenicheng/dsh-annotate/commit/f54652452b6e8d05aa904567b44ce102491086c7))
* **scripts:** skip untracked scratch dirs in check-syntax ([a703ac1](https://github.com/modenicheng/dsh-annotate/commit/a703ac19d4519dfb9aa7473fc4d2c0e09139f293))


### Performance

* **background:** stop rebroadcasting status for retry bookkeeping ([5426cc0](https://github.com/modenicheng/dsh-annotate/commit/5426cc0147af28610eb193cfd22ad32622185017))
* **extension:** back off a pin's whole-document re-anchor ([f81a02c](https://github.com/modenicheng/dsh-annotate/commit/f81a02c72b6c14e7b9c0a49541ff7a9a1e0cd4c8))
* **extension:** compare badge items field-wise instead of by signature ([6ba7717](https://github.com/modenicheng/dsh-annotate/commit/6ba7717ae6f2987b0c7d7402db2a3ef57da44967))
* **extension:** keep the overlay chip text untouched while it is unchanged ([a8ff46a](https://github.com/modenicheng/dsh-annotate/commit/a8ff46a9f5247ec79c39c477d804f2183fa378e1))
* **extension:** parse the shortcut spec when preferences change, not per keydown ([139ffd1](https://github.com/modenicheng/dsh-annotate/commit/139ffd19f7d76e696255a7b46e2f49a5e1b2a765))
* **extension:** skip the similarity text scan when it cannot win ([f688a3b](https://github.com/modenicheng/dsh-annotate/commit/f688a3bd4f6a5e475267c0d8f08e8f79da4b6352))
* **protocol:** reuse the mention regex and the frame decoder ([1f05bfc](https://github.com/modenicheng/dsh-annotate/commit/1f05bfc6ffe8a8b89e0a740ec0cd58e54166fc0e))


### Documentation

* count Node 26 in the CI matrix ([e316ce1](https://github.com/modenicheng/dsh-annotate/commit/e316ce18a84dc3c07e8357fa161e622bec1592de))
* **decisions:** record the queue dock's pull serialization and revision guard ([83d159c](https://github.com/modenicheng/dsh-annotate/commit/83d159c921a7d5aaf42bdfa65a0aadef6d8ab8a7))
* describe the DSH compatibility smoke ([f5b0463](https://github.com/modenicheng/dsh-annotate/commit/f5b0463d1a228728bea10b7b89685cbb2af118f6))
* **distribution:** describe the release-please path as it runs ([6020618](https://github.com/modenicheng/dsh-annotate/commit/602061807405f7be51d10111492f5098b7bc9bfd))
* fix the check description, asset note, and plugin page ([45eca36](https://github.com/modenicheng/dsh-annotate/commit/45eca36f9151cc0caf264584049791eaecaf9d18))
* **plan:** M5's DSH compatibility matrix is dsh-compat.yml (follow-up to [#74](https://github.com/modenicheng/dsh-annotate/issues/74)). ([fb59d7a](https://github.com/modenicheng/dsh-annotate/commit/fb59d7a803306a900536af4544a7511416c85837))
* **plan:** point the DSH compatibility matrix at dsh-compat.yml ([c1dfe6b](https://github.com/modenicheng/dsh-annotate/commit/c1dfe6b3a84bfac5652a9b4518c222a1d4c88202))
* **plan:** retire stale milestones and anchors ([9eb0376](https://github.com/modenicheng/dsh-annotate/commit/9eb0376747493bdea1d46cafbe58f41522f7bf8c))
* **plugin:** list the webview page routes and describe the page gate as it is ([56a8b6f](https://github.com/modenicheng/dsh-annotate/commit/56a8b6f5a3f47d43debcc18f75915c6a09c02fb9))
* point download links at the latest release ([c99e16a](https://github.com/modenicheng/dsh-annotate/commit/c99e16a8c496a02da040f1b61853aa81d2fd89a2))
* **privacy:** name the console capture and the picker routes as they are ([776810b](https://github.com/modenicheng/dsh-annotate/commit/776810be16763fa3ccb9a806afd42e9f5b5cb15c))
* record DSH 0.3.0-rc.2 compatibility ([33213bd](https://github.com/modenicheng/dsh-annotate/commit/33213bdcf9bf1b49df110f95822bcca0cc17463d))
* record DSH 0.3.0-rc.4 verification with extension Origin ([7873c2c](https://github.com/modenicheng/dsh-annotate/commit/7873c2c7cd1f043b37096ad6db4efa0f5db19c26))
* state the Node.js requirement per DSH line ([5aba716](https://github.com/modenicheng/dsh-annotate/commit/5aba716a815b75ab349a4cbc2d43e9f90ec189a4))


### CI

* add a DSH compatibility smoke matrix ([f7d81e1](https://github.com/modenicheng/dsh-annotate/commit/f7d81e135899ecfcbcea910f60e632ee80500927))
* align the sync-dev checkout with the other workflows ([9ee909b](https://github.com/modenicheng/dsh-annotate/commit/9ee909bdd8741bc4f466ba4bee3f676df69f770a))
* drop the unused id-token grant from the release-please build job ([518fead](https://github.com/modenicheng/dsh-annotate/commit/518fead47d04e6af13f0ade0e13854e651aea9f8))
* pin pnpm 10.34.10 through packageManager ([e682c2e](https://github.com/modenicheng/dsh-annotate/commit/e682c2e2e643d65617ea2ba6c7da00fd630b651d))
* **plugin:** declare ui-primitives as a client external ([0bfaf6a](https://github.com/modenicheng/dsh-annotate/commit/0bfaf6a9d9f942c1b0a00d65adfee6df0130011d))
* run the push trigger on main and dev only ([9c3f7a3](https://github.com/modenicheng/dsh-annotate/commit/9c3f7a3bec54baebc11c31632c6cb2b29e9bc2fa))
* serialise release-please runs ([62796ad](https://github.com/modenicheng/dsh-annotate/commit/62796ad4f591812fda0013866305506544cf03ac))
* take the smoke matrix's pnpm from packageManager ([3105f46](https://github.com/modenicheng/dsh-annotate/commit/3105f466e26c62b521357bc25a0b9bec9b572ed6))
* test on Node 26 as well ([375b0b6](https://github.com/modenicheng/dsh-annotate/commit/375b0b60b5481406a0b9331a39340aa038bddf5d))


### Internal

* **extension:** drop dead describeHost branch ([52ff26f](https://github.com/modenicheng/dsh-annotate/commit/52ff26f85f1dfab5b7316eefba3301dd4a661118))
* **extension:** restore the dropped path assertion and lint unused variables as errors ([7593ca3](https://github.com/modenicheng/dsh-annotate/commit/7593ca3888fa2c6cfd83bb7d03635aa4c342e417))
* **hooks:** read the Biome version from package.json ([c9527b0](https://github.com/modenicheng/dsh-annotate/commit/c9527b0ea41fc414179a8d7d8d635833ccbb2a86))
* **plugin:** give the mounted webServer context an on stub ([b00a7fd](https://github.com/modenicheng/dsh-annotate/commit/b00a7fdefa1642ede8a1f9f39f47e3dc95366079))
* **plugin:** navigate created sessions through ctx.get, not a page global ([3b2d61a](https://github.com/modenicheng/dsh-annotate/commit/3b2d61a6c4fc4951825f88d8fba0c6220dd2f11c))
* **plugin:** share one client.js VM loader across tests ([db2363b](https://github.com/modenicheng/dsh-annotate/commit/db2363b0da2da0a29209e996e4c2994cf2716f43))
* **plugin:** share one readJson across routes ([2cbd385](https://github.com/modenicheng/dsh-annotate/commit/2cbd3858fda39d2cd081ffff09fb9a06dfb2b173))
* **protocol:** cover the remaining frames and limits ([d98f1f3](https://github.com/modenicheng/dsh-annotate/commit/d98f1f3bdc9a3b96f280aa9800c1fd43261b465f))
* **scripts:** add --check to sync-webview-bundle and name it a generated file ([0a4d642](https://github.com/modenicheng/dsh-annotate/commit/0a4d642f725f9d4a4dd5df25b7c728d0bad50d2f))
* **scripts:** share protocol constants in smoke-ws and clean up ([7326cf5](https://github.com/modenicheng/dsh-annotate/commit/7326cf54a41254b4bfecde179702d3206bfef8ea))

## [1.1.1](https://github.com/modenicheng/dsh-annotate/compare/v1.1.0...v1.1.1) (2026-12-13)

### Bug Fixes

* **Annotation comments:** You can type, move the cursor, and use Backspace, Delete, Select All and Undo again in the browser extension and DSH Desktop. ([#60](https://github.com/modenicheng/dsh-annotate/pull/60))

## [1.1.0](https://github.com/modenicheng/dsh-annotate/compare/v1.0.0...v1.1.0) (2026-12-13)

**DSH Desktop support.** The plugin can now annotate DSH Desktop's host window (`dsh-app://`) and the pages in its sidebar `<webview>` without the browser extension. `<webview>` submissions carry a cropped screenshot; host-window submissions carry DOM, text, and anchor context only, because DSH's preload exposes no host-window screenshot API. This needs a DSH Desktop build that serves `dsh-app://` and exposes `connection.authentication` (verified on 0.2.1-rc.2 / Electron 44). `PROTOCOL_VERSION` stays at 1; regular Firefox / Zen / Chromium extension flows and `dsh web` sessions are unchanged.


### Features

* browse the host directory tree for a new workspace (M4.7b) ([#47](https://github.com/modenicheng/dsh-annotate/issues/47)) ([2d5987a](https://github.com/modenicheng/dsh-annotate/commit/2d5987aa0f9764dda05c182e1a99da0ca2682a83))
* choose the new workspace from known locations (M4.7a) ([#46](https://github.com/modenicheng/dsh-annotate/issues/46)) ([7273a5b](https://github.com/modenicheng/dsh-annotate/commit/7273a5b7f59e5ba3648ff60fb90344177d366fc4))
* **desktop:** add DSH Desktop webview and self-annotation integration ([#58](https://github.com/modenicheng/dsh-annotate/pull/58)) ([0fb6a68](https://github.com/modenicheng/dsh-annotate/commit/0fb6a6842ae0546e9bd80ace57b2009fbdd6f9d3))
* flatten the new-workspace picker into one directory browser (M4.7c) ([#48](https://github.com/modenicheng/dsh-annotate/issues/48)) ([1caabf5](https://github.com/modenicheng/dsh-annotate/commit/1caabf5c1c34142dd59b9d2a2f35b7c650a597d9))
* icons ship as assets; the directory breadcrumb keeps its tail ([#52](https://github.com/modenicheng/dsh-annotate/issues/52)) ([a4726ed](https://github.com/modenicheng/dsh-annotate/commit/a4726ed6d38ac975f98a62a70dfab7232731eee7))
* keep registered workspaces one click away in the flat picker (M4.7c) ([#49](https://github.com/modenicheng/dsh-annotate/issues/49)) ([29641b7](https://github.com/modenicheng/dsh-annotate/commit/29641b7aefe175f86969c9f5d43188ef49942b08))
* mirror the picker's own shape in the new-session panel (M4.7c) ([#50](https://github.com/modenicheng/dsh-annotate/issues/50)) ([fe11e66](https://github.com/modenicheng/dsh-annotate/commit/fe11e66cec4d6079ca31cf1e06a7bde95d93a5c5))
* panel chrome redesign and a design-token layer for the HUD ([#51](https://github.com/modenicheng/dsh-annotate/issues/51)) ([1e2ee83](https://github.com/modenicheng/dsh-annotate/commit/1e2ee83a1e078bfbfa7ad181ad2b6b8a45ade89b))


### Bug Fixes

* **extension:** keep keys typed in the composer away from the page ([a76ccfa](https://github.com/modenicheng/dsh-annotate/commit/a76ccfa5671549992de3ee864f90dd851631f0d6))
* **plugin:** show the whole page URL on the annotation card ([fe77865](https://github.com/modenicheng/dsh-annotate/commit/fe778658d24b2daeedc05e9c9ef7d5bbc3edfc5e))
* **release:** check out the run ref before the npm lane's local action ([626ed43](https://github.com/modenicheng/dsh-annotate/commit/626ed433e0b06b9d5cf95031908bdaa4a379e73c))
* **release:** each publish lane verifies itself ([49a5812](https://github.com/modenicheng/dsh-annotate/commit/49a58127c86a1cd53261395a87640b1f676b79fc))
* **release:** read the Edge publish opt-in through the channels job ([4d44814](https://github.com/modenicheng/dsh-annotate/commit/4d44814bfa7799649ff2a72a6a1e30641411ac6a))
* **release:** split the asset pattern list before handing it to gh ([ec6f375](https://github.com/modenicheng/dsh-annotate/commit/ec6f3756dc82b68e82d1218b526df0b98ae883aa))
* **release:** treat AMO's approval timeout as an accepted submission ([c8a340f](https://github.com/modenicheng/dsh-annotate/commit/c8a340f6b86e640be1db5e4feafd47105ccc56e4))
* **release:** verify inline and refresh the AMO lane actions from the run ref ([ff26995](https://github.com/modenicheng/dsh-annotate/commit/ff26995d51a4909a36d77af0e3a6a6cd4fcec4b1))


### Documentation

* post-1.0.0 documentation batch ([#44](https://github.com/modenicheng/dsh-annotate/issues/44)) ([4a00cff](https://github.com/modenicheng/dsh-annotate/commit/4a00cff669325ea97574c1254a1eb2a78cfd12f1))
* store listings live, agent-first install, README without internal status ([#54](https://github.com/modenicheng/dsh-annotate/issues/54)) ([17f5470](https://github.com/modenicheng/dsh-annotate/commit/17f54700ccf14c303f35be24273de5547e4cb1c2))


### CI

* **release:** gate the draft build on an explicit input, not event_name ([d4cddd5](https://github.com/modenicheng/dsh-annotate/commit/d4cddd5f1d3e72662a5d203902ba520649f6949d))

## [1.0.0](https://github.com/modenicheng/dsh-annotate/compare/v0.1.4...v1.0.0) (2026-11-21)

First public release. Beyond the commit log:

- **Breaking — bridge token:** the `/ext/anno/sessions` and `/ext/anno/session-create` routes accept the bridge token only via `Authorization: Bearer` or the `x-anno-token` header, never in the URL query string (tokens in URLs leak into host and reverse-proxy access logs). Update the extension and the plugin together.
- **Protocol:** hello now negotiates a version window (`MIN_PROTOCOL_VERSION..PROTOCOL_VERSION`) instead of one exact version. Both bounds are 1 in this release, so the wire format is unchanged; the window exists so the next wire change does not disconnect every installed extension at once.
- **DSH requirement:** the plugin needs DeepSeek Harness ≥ 0.2.0 (`engines.dsh` floor).
- **Stores:** submitted to Firefox (AMO) and the Chrome Web Store at launch; the Edge Add-ons listing follows later — Edge browsers can also install the Chrome Web Store build.


### ⚠ BREAKING CHANGES

* **bridge:** stop accepting the bridge token in URL query strings

### Features

* **extension:** add right-click and post-send exit gestures ([e22ab8f](https://github.com/modenicheng/dsh-annotate/commit/e22ab8f8950071302bbdab22cef4021454be7578))
* **extension:** annotate the current page from the popup ([4935172](https://github.com/modenicheng/dsh-annotate/commit/4935172ce60ccfe8237c4a68f5c1047691df3965))
* **extension:** make the annotate shortcut configurable ([11fba1a](https://github.com/modenicheng/dsh-annotate/commit/11fba1ab3c79dd43f754f12da83b6eda8c863e27))
* **extension:** record the activation path in a diagnostics panel ([1f85f32](https://github.com/modenicheng/dsh-annotate/commit/1f85f329639819021431e9a00a86990709f61f59))
* **extension:** rewrite the popup for users and rework the annotate block ([3126f6a](https://github.com/modenicheng/dsh-annotate/commit/3126f6a52a050c0c48e9e8c72a98328eecbc6a83))
* **extension:** translate the popup into the browser language ([6e97a3d](https://github.com/modenicheng/dsh-annotate/commit/6e97a3d24248224ad03c7c9b9d0e1520f43af846))
* **extension:** widen or narrow the element pick with Tab ([9616457](https://github.com/modenicheng/dsh-annotate/commit/961645777815466938605202e1b501e0e5701d88))
* **protocol:** negotiate a version window instead of one exact protocol ([a293b61](https://github.com/modenicheng/dsh-annotate/commit/a293b611ce18a07f521f60516eee2b75ce6f9473))


### Bug Fixes

* B-group audit follow-ups (scroll/IME/marquee, backoff persistence, dedup, CI hardening, tests, docs) ([472a1f0](https://github.com/modenicheng/dsh-annotate/commit/472a1f0ede3a24618c67f84cb240607f7b11f317))
* **background:** only reconnect the bridge when connection prefs change ([814d03e](https://github.com/modenicheng/dsh-annotate/commit/814d03e2c10aeba9526f3f5f7e2db0c28b236355))
* **background:** restore the retry backoff across event-page restarts ([cb17586](https://github.com/modenicheng/dsh-annotate/commit/cb175861728476be9a72f8b13be689839c1032db))
* **bridge:** stop accepting the bridge token in URL query strings ([c48a541](https://github.com/modenicheng/dsh-annotate/commit/c48a541dc75fbda623a8688182da55dfd7f79e10))
* **ci:** keep release PRs green and split fmt out of the test matrix ([4e5c9ad](https://github.com/modenicheng/dsh-annotate/commit/4e5c9ad3b2f660a212f7c0572f823a7f7ffcf777))
* **ci:** stop format-checking the bot-rewritten extension manifest ([dcf468d](https://github.com/modenicheng/dsh-annotate/commit/dcf468da0c50057e415b84f96d298552e7f777bb))
* **extension:** anchor a cross-block selection over all of its blocks ([5b52510](https://github.com/modenicheng/dsh-annotate/commit/5b52510a95807157d62f097ff9f0991647946dea))
* **extension:** compensate the marquee start for mid-drag scrolling ([1a2eb73](https://github.com/modenicheng/dsh-annotate/commit/1a2eb737468cc8e3f41932156da86ad86b1468e3))
* **extension:** install the console hook as a MAIN-world content script ([b1b712a](https://github.com/modenicheng/dsh-annotate/commit/b1b712a5d98756875146da886923324d56b4468e))
* **extension:** keep composer with its target on scroll and guard IME Enter ([4d4835a](https://github.com/modenicheng/dsh-annotate/commit/4d4835ac8c2d4d442b0ac2c9663e16d4916f5dfa))
* **extension:** keep the annotation layer out of screenshots ([eec5e83](https://github.com/modenicheng/dsh-annotate/commit/eec5e83fca43a0e474b5e6051afbdb5703611c45))
* **extension:** one-row status bar and a collapsing feedback line ([28a3d6a](https://github.com/modenicheng/dsh-annotate/commit/28a3d6adfc103c01519ce9fa8302923e67f954a0))
* **extension:** pin the status bar to the popup's bottom edge ([0cdb3df](https://github.com/modenicheng/dsh-annotate/commit/0cdb3df95fe286b4b3dd5d4d3b49f178d73f9c59))
* **extension:** refresh annotations on SPA route changes ([63536f8](https://github.com/modenicheng/dsh-annotate/commit/63536f85da7949bd69413673878a2d892cba59c0))
* **extension:** reject a remembered address stamped in the future ([d080cbc](https://github.com/modenicheng/dsh-annotate/commit/d080cbcae4e4a0dee82491423a0e7d225706f8db))
* **extension:** replace the stale shadow host after a re-injection ([cb7dd8a](https://github.com/modenicheng/dsh-annotate/commit/cb7dd8a122a01b619a65ef032a744f9bc27f91f9))
* **extension:** restore the scheduler stop contract ([e79d8bf](https://github.com/modenicheng/dsh-annotate/commit/e79d8bf287d46daeaa6635a1e6c300424d2b0f73))
* **extension:** scope a selection's geometry to its anchor block ([5ae4eb1](https://github.com/modenicheng/dsh-annotate/commit/5ae4eb18d218e040208436607ba0a9f09f5da9c5))
* **hooks:** pass biome the include roots so the check works in worktrees ([a9ca7d8](https://github.com/modenicheng/dsh-annotate/commit/a9ca7d888cb61a534e2bfd7da2ff2892cac95664))
* **plugin:** gate the GUI routes with the host Connection fence ([#25](https://github.com/modenicheng/dsh-annotate/issues/25)) ([e4a3996](https://github.com/modenicheng/dsh-annotate/commit/e4a39960c407f5be2f57e394b44a0c3a1c36a903))
* **plugin:** keep serialized saves writing after a failure ([352fe95](https://github.com/modenicheng/dsh-annotate/commit/352fe959a2985daacbe969c6d26ef9a70235ab08))
* **plugin:** refuse unknown mutate actions at the switch default ([e209aaa](https://github.com/modenicheng/dsh-annotate/commit/e209aaaba12f7c520c8bd9685fcc3ebf967e56be))
* **plugin:** scan the full store in annotate_clear, not the 200-row list window ([bd99f4f](https://github.com/modenicheng/dsh-annotate/commit/bd99f4f394f2f9f83165efcc4842147b19b1fa5e))
* **scripts:** keep .tmp- scratch out of the syntax gate ([933a3ef](https://github.com/modenicheng/dsh-annotate/commit/933a3efdb6c255aa175a7a82f4c47acd15f1bcd8))
* **store:** put amo-metadata.json in the AMO v5 wire format ([cc6a9bd](https://github.com/modenicheng/dsh-annotate/commit/cc6a9bd4b0da36ad239afd30d81eafe934dbf9ff))


### Documentation

* add README banner images ([841d54b](https://github.com/modenicheng/dsh-annotate/commit/841d54bd7202aee9b89b634cdb86b7aeaf0a5a3f))
* align private package versions and state the Chromium QA reality ([3d592b6](https://github.com/modenicheng/dsh-annotate/commit/3d592b682dbc81311998fb0855fef972042115b3))
* describe the dev integration branch and main-only-release model ([c01bf4c](https://github.com/modenicheng/dsh-annotate/commit/c01bf4c34203024218fdb3f45a863eb8d43b0a14))
* describe the Tab hierarchy walk in the gesture docs ([1c02000](https://github.com/modenicheng/dsh-annotate/commit/1c02000048cf05e7a68af3a6764a3571b4af1e90))
* **distribution:** describe the parallel lanes and the v5 metadata ([2520437](https://github.com/modenicheng/dsh-annotate/commit/2520437400c2dcba26b3e4d94599363044d34e0a))
* **distribution:** describe the release-please release path ([7de13be](https://github.com/modenicheng/dsh-annotate/commit/7de13be71f319a9ef78183478117a42368c2930a))
* **distribution:** document the community catalog listing ([#14](https://github.com/modenicheng/dsh-annotate/issues/14)) ([fd348fb](https://github.com/modenicheng/dsh-annotate/commit/fd348fb73cd8ba02c8c8adec1fe5e3ce04ffe9c9))
* document annotate_delete and correct toolchain facts ([0acdf86](https://github.com/modenicheng/dsh-annotate/commit/0acdf86dbb3ca22c213e0bf559d7e84e203798d9))
* document the annotation controls, exits, and diagnostics ([f2e7ebd](https://github.com/modenicheng/dsh-annotate/commit/f2e7ebd3d774e19af11d0d0db7c4b668b96c2c6e))
* reorder READMEs for users and add release-based manual install ([9a2ec16](https://github.com/modenicheng/dsh-annotate/commit/9a2ec160a90ad5f8bf3e4916d5cd14711d6fa392))
* rewrite AGENTS.md for the protected main ([3bc3c23](https://github.com/modenicheng/dsh-annotate/commit/3bc3c230a235c60be36222a0f1a0801e41bb729b))
* spell out the Chromium shortcut setup in the install guides ([af4d564](https://github.com/modenicheng/dsh-annotate/commit/af4d5641a413ca745cd83e53d11b5fa0caee655c))
* **store:** add the Edge privacy paste sheet ([be24395](https://github.com/modenicheng/dsh-annotate/commit/be243954b8c8df47685a7dcb767b14c43d4b563a))
* **store:** unwrap listing fields to single lines ([#16](https://github.com/modenicheng/dsh-annotate/issues/16)) ([e62914e](https://github.com/modenicheng/dsh-annotate/commit/e62914edd1645a81ea74ca122c3789a0808297fd))
* sync the popup description with the rewrite ([f598687](https://github.com/modenicheng/dsh-annotate/commit/f5986876b15565f98306bfc2c07f5e96b347eecc))
* user-first READMEs with release-based manual install; fix pre-commit in worktrees ([21797e9](https://github.com/modenicheng/dsh-annotate/commit/21797e9bd85cbd13082ed48ff6345decbf2b844f))


### CI

* **dev:** add sync-dev workflow to fast-forward main back into dev ([1370e09](https://github.com/modenicheng/dsh-annotate/commit/1370e09a56cdfa3d9dc77cc6e74e6a179bf8f15c))
* **dev:** skip sync when main is already contained in dev ([b62986e](https://github.com/modenicheng/dsh-annotate/commit/b62986e5f93aa48c2799a2c2311f630c81b850e8))
* pin third-party actions to commit SHAs ([039532e](https://github.com/modenicheng/dsh-annotate/commit/039532e5de32a93c10eb6432d354bb55edb7f57b))
* **release:** draft the release with git-cliff conventional notes ([3bd3e07](https://github.com/modenicheng/dsh-annotate/commit/3bd3e07d6c403c012df16ceec7c040d7a6eab8fb))
* **release:** drop the hand-pushed tag path; release-please is the only way in ([94b816e](https://github.com/modenicheng/dsh-annotate/commit/94b816ea4039e18fed6c62bc403ec432242a763c))
* **release:** fix the AMO submission and split the release CD into parallel per-store lanes ([e1d3d98](https://github.com/modenicheng/dsh-annotate/commit/e1d3d98f415f70036d10911f096dd2d3b7a011a5))
* **release:** grant the caller the permissions the called workflow declares ([2dd006c](https://github.com/modenicheng/dsh-annotate/commit/2dd006c64ca96a3147b65015789b5c7a978931e0))
* **release:** let release-please own the version bump and the draft release ([fd11a97](https://github.com/modenicheng/dsh-annotate/commit/fd11a97cee9d1796e524c421752e663f44003f58))
* **release:** reconcile the parallel lanes with the release-please draft path ([4ed02d3](https://github.com/modenicheng/dsh-annotate/commit/4ed02d34c2a4fb81f6af3756453bee8ae83c9b90))
* **release:** repeat the caller grant at job level for the reusable call ([0ed3f36](https://github.com/modenicheng/dsh-annotate/commit/0ed3f36bc4fb6c04e2c2354250605ef4f5824f3c))
* **release:** split the pipeline into parallel per-store lanes ([042efdd](https://github.com/modenicheng/dsh-annotate/commit/042efdd8e35ae8739db8ca600e8ae7e13dda7d65))
* **release:** submit the released Chromium zip to Edge Add-ons ([7902c48](https://github.com/modenicheng/dsh-annotate/commit/7902c48cc856ec3adcbf9860b8ad9548b0e0f6cd))
* share the verified-asset download and tighten the release pipelines ([61760bc](https://github.com/modenicheng/dsh-annotate/commit/61760bc9e85d69201872ca8045a256ef1ea7a5c8))
* split the format check out of the node test matrix ([36ce7b1](https://github.com/modenicheng/dsh-annotate/commit/36ce7b1150269a1ea54f774c6caa020b8bc30c4d))


### Internal

* **background:** unify the address probe and carry instanceId through the scheme cache ([9c21a63](https://github.com/modenicheng/dsh-annotate/commit/9c21a6314e3c2934e7f0581b2d1f24a3d1e6310c))
* **extension:** cover the anchor and hydrator core ([c5d10eb](https://github.com/modenicheng/dsh-annotate/commit/c5d10eb67228e81597d8e9ab48be3a34eba4b16f))
* **extension:** drop an unused parameter in the composer harness ([283fa3a](https://github.com/modenicheng/dsh-annotate/commit/283fa3aaf89eacf451a2497a8a61ebea7260c539))
* **extension:** drop dead code (ui.badgeLabel, offscreen strings, scheduler.stop) ([1cdd729](https://github.com/modenicheng/dsh-annotate/commit/1cdd7298c2f2df627b67c1f5d673c173f652eb0d))
* **extension:** drop two more unused destructures in the composer harness ([ac0b8c1](https://github.com/modenicheng/dsh-annotate/commit/ac0b8c12a9cff78f5ff9de0f53e6bbf9b0edaa7f))
* **extension:** generate the content-script list in one shared place ([c655721](https://github.com/modenicheng/dsh-annotate/commit/c655721d1cbd81f34be6af5b815b019c75dc0a85))
* **extension:** pin the outbox queue invariants ([6074632](https://github.com/modenicheng/dsh-annotate/commit/607463287dcc97d498d995adf3adc9c1fa787c1c))
* **extension:** remove the diagnostics ring and its content feed ([9e7768d](https://github.com/modenicheng/dsh-annotate/commit/9e7768d468e14aaeac6994cc2c42058d67c044c5))
* **extension:** remove the payload fallback and a dead read ([61d9690](https://github.com/modenicheng/dsh-annotate/commit/61d9690ddd5ced7ca395793295f6f948918bf2d5))
* **extension:** share clampOffset and the whitespace normalizer ([7c1174f](https://github.com/modenicheng/dsh-annotate/commit/7c1174f339289298a2538b8a897b37443cef541b))
* **extension:** silence two unused bindings in the outbox harness ([e11d909](https://github.com/modenicheng/dsh-annotate/commit/e11d909d492d25d04d3c64571eda883db34341c3))
* fold main into a4-token-header (DETAIL endpoint list) ([d12bc07](https://github.com/modenicheng/dsh-annotate/commit/d12bc0786770c2893a947c600b0db9eb2198972c))
* fold main into b-followups before landing ([13bdd3b](https://github.com/modenicheng/dsh-annotate/commit/13bdd3b9a678bd298379fec646cc7cabe9c134e9))
* merge origin/dev (docs/chrome-shortcut-guide) into popup-polish ([7cae67b](https://github.com/modenicheng/dsh-annotate/commit/7cae67b1e92cb8e3965e2d296c7b7c917ad80b8f))
* **plugin:** relax engines.dsh to a floor of 0.2.0 ([f59f52e](https://github.com/modenicheng/dsh-annotate/commit/f59f52e39d9910b15bc8f1966df9ceae79ef79bb))
* **scripts:** check the client mention regex against the protocol parser ([5484fc7](https://github.com/modenicheng/dsh-annotate/commit/5484fc70dcf3075e001d6731137673efb0da9f37))
