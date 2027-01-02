# Changelog

## [0.36.0](https://github.com/mokly-ai/mokly/compare/v0.35.0...v0.36.0) (2027-01-02)


### ⚠ BREAKING CHANGES

* **cloud:** let agents create threads with their own permission ([#481](https://github.com/mokly-ai/mokly/issues/481))

### Features

* **cloud:** let agents create threads with their own permission ([#481](https://github.com/mokly-ai/mokly/issues/481)) ([ee3ba41](https://github.com/mokly-ai/mokly/commit/ee3ba41287fe671f6753613847c69024ecba54fa))
* **cloud:** let outside AI agents read catalogues and comments over MCP ([#144](https://github.com/mokly-ai/mokly/issues/144)) ([b311c0c](https://github.com/mokly-ai/mokly/commit/b311c0cfc82d18e8c6f73ef46f44cff8fb532733))
* **viewer:** show every selected view of a use case's steps ([#455](https://github.com/mokly-ai/mokly/issues/455)) ([0ad9b16](https://github.com/mokly-ai/mokly/commit/0ad9b16a996584c0b4a22194aeb887ff9315f58f))


### Bug Fixes

* **changes:** take a self-import from the Vite root on both sides ([#475](https://github.com/mokly-ai/mokly/issues/475)) ([301064a](https://github.com/mokly-ai/mokly/commit/301064a23ab8d6cd9de2a840d1a8e1c59685668f))
* **changes:** warn for an ignored link of a Vite stylesheet import ([#465](https://github.com/mokly-ai/mokly/issues/465)) ([b6469e5](https://github.com/mokly-ai/mokly/commit/b6469e5089cb720d898b1a754c26ed484fd696c5))
* **changes:** warn for an ignored link that an import goes through ([#446](https://github.com/mokly-ai/mokly/issues/446)) ([4e57a02](https://github.com/mokly-ai/mokly/commit/4e57a02f3fb75ac864dc78e757cebdf261a13b45))
* **changes:** warn for an ignored link to a root or a Storybook folder ([#464](https://github.com/mokly-ai/mokly/issues/464)) ([2a7adf7](https://github.com/mokly-ai/mokly/commit/2a7adf7c049c92bf95e7157f28e7ded902ee753a))
* **cli:** print a path with bytes that are not UTF-8 exactly ([#486](https://github.com/mokly-ai/mokly/issues/486)) ([60a2a96](https://github.com/mokly-ai/mokly/commit/60a2a96df4814d750e8b7e40f6820b5c77eba4e1))
* **cli:** stop the sidecar sooner, name a broken preview file, and keep the Git index unwritten ([#552](https://github.com/mokly-ai/mokly/issues/552)) ([f88aad7](https://github.com/mokly-ai/mokly/commit/f88aad7f9ed7c4906f21c96b16dad9013045c057))
* **compare:** keep the build of the head when a base file changes ([#545](https://github.com/mokly-ai/mokly/issues/545)) ([acda53f](https://github.com/mokly-ai/mokly/commit/acda53f813c834ee9cd0e64ebfe024db4dbff538))
* **comparison:** keep the failure of a base page that loaded changed code ([#548](https://github.com/mokly-ai/mokly/issues/548)) ([45edf9a](https://github.com/mokly-ai/mokly/commit/45edf9a1df9706f74216ac91f182a8ef47f5578f))
* **deps:** accept the glob childrenIgnored advisory for Expo 56 ([#468](https://github.com/mokly-ai/mokly/issues/468)) ([29766e6](https://github.com/mokly-ai/mokly/commit/29766e6243cecabc63c8fedafc6b5f1d6f83bb8b))
* **deps:** resolve the new glob, js-yaml, and ws advisories ([#460](https://github.com/mokly-ai/mokly/issues/460)) ([3038249](https://github.com/mokly-ai/mokly/commit/30382492a862b486533c2df696d3c7afa8b773b4))
* **frame:** clip and scroll at the client area of transformed boxes ([#508](https://github.com/mokly-ai/mokly/issues/508)) ([80e007a](https://github.com/mokly-ai/mokly/commit/80e007ac9d2307f41f6c3306cdf6ffdd5b3542f2))
* **frame:** scroll exactly in fractional containers and report changes after errors ([#516](https://github.com/mokly-ai/mokly/issues/516)) ([ebad252](https://github.com/mokly-ai/mokly/commit/ebad2528e71b366ee313d40ba9f2726b57c4bb42))
* **frame:** show the near end of a target larger than its container ([#511](https://github.com/mokly-ai/mokly/issues/511)) ([87b957b](https://github.com/mokly-ai/mokly/commit/87b957b5b9e61edd81545a3118a036182a5a9e6d))
* **git:** match index names in another case and read junctions as folders ([#449](https://github.com/mokly-ai/mokly/issues/449)) ([6565eef](https://github.com/mokly-ai/mokly/commit/6565eefe3f69533a129729dee997ee5c329e1baf))
* **postcss:** accept a URL object as the importer of import.meta.resolve ([#534](https://github.com/mokly-ai/mokly/issues/534)) ([ba62aa3](https://github.com/mokly-ai/mokly/commit/ba62aa3314630addf6b25fc581acd4a2a6f5a8a5))
* **postcss:** give computed imports the names of a CommonJS file ([#529](https://github.com/mokly-ai/mokly/issues/529)) ([6f87732](https://github.com/mokly-ai/mokly/commit/6f87732a13570dfb43d85db68b375762aad75a50))
* **postcss:** import packages from the place of a required module first ([#535](https://github.com/mokly-ai/mokly/issues/535)) ([3e2aa65](https://github.com/mokly-ai/mokly/commit/3e2aa65d2aaf9290ded5474357754ef9dfdcc944))
* **postcss:** load the repository files of the base in installed packages ([#539](https://github.com/mokly-ai/mokly/issues/539)) ([8a4d4fd](https://github.com/mokly-ai/mokly/commit/8a4d4fdc590fec208d8a634c17843bfb8e06a7ac))
* **postcss:** make import.meta.resolve work in a PostCSS module ([#530](https://github.com/mokly-ai/mokly/issues/530)) ([7a65338](https://github.com/mokly-ai/mokly/commit/7a65338de4b09ff81b6b66d6db181fb34dc8ee18))
* **postcss:** start the imports of a loaded module at its own folder ([#521](https://github.com/mokly-ai/mokly/issues/521)) ([cefe6a2](https://github.com/mokly-ai/mokly/commit/cefe6a2bf664d7dbd4f135cf584fe0ea77fde576))
* **release:** follow a known CI run that the run lists lose ([#513](https://github.com/mokly-ai/mokly/issues/513)) ([cbe85b6](https://github.com/mokly-ai/mokly/commit/cbe85b660734ead85150d0bbe9e08a246e1a8055))
* **render:** see a moved file link of a template import ([#457](https://github.com/mokly-ai/mokly/issues/457)) ([18c39e2](https://github.com/mokly-ai/mokly/commit/18c39e28fb6fbfee046e16f6be069f4ba5822796))
* **serve:** end the rebuild loops of a main.* whose process rewrites watched files ([#484](https://github.com/mokly-ai/mokly/issues/484)) ([15e08c9](https://github.com/mokly-ai/mokly/commit/15e08c9c22aea9e5de585786e12ff7a4bcfa049f))
* **serve:** end the rebuilds of a main.* that makes a folder again ([#452](https://github.com/mokly-ai/mokly/issues/452)) ([8392934](https://github.com/mokly-ai/mokly/commit/83929343adac88f99292d7f28aa885703ce41ddf))
* **serve:** end the third compile of a writing plugin with several sidecars ([#497](https://github.com/mokly-ai/mokly/issues/497)) ([93c52db](https://github.com/mokly-ai/mokly/commit/93c52db01bb28ed2287475b625efeca066fcf6db))
* **serve:** end two more rebuild loops of a Storybook main.* ([#469](https://github.com/mokly-ai/mokly/issues/469)) ([d5fa5bf](https://github.com/mokly-ai/mokly/commit/d5fa5bf666c7061de2c2a6aa5a43a7beb0a2fd50))
* **serve:** follow a better file of the package that supplies an import ([#493](https://github.com/mokly-ai/mokly/issues/493)) ([12c2e57](https://github.com/mokly-ai/mokly/commit/12c2e5756b83967dc3e0defd003279e3e9c7c968))
* **serve:** follow a package file that arrives while a build runs ([#506](https://github.com/mokly-ai/mokly/issues/506)) ([a78ba35](https://github.com/mokly-ai/mokly/commit/a78ba35dd7814037f9ebbbc2dbe1ed892f595326))
* **serve:** forget a path that main.* removed after ten idle rebuilds ([#494](https://github.com/mokly-ai/mokly/issues/494)) ([a0ba139](https://github.com/mokly-ai/mokly/commit/a0ba13952e3911c4ce58d0ebdb7376a7b9a5237f))
* **serve:** return to a nearer package file with the default compiler ([#474](https://github.com/mokly-ai/mokly/issues/474)) ([30b2c1e](https://github.com/mokly-ai/mokly/commit/30b2c1e9f96dec7ec48ba343511b654ff57e73d2))
* **serve:** see a folder that replaces a reported one ([#432](https://github.com/mokly-ai/mokly/issues/432)) ([7325024](https://github.com/mokly-ai/mokly/commit/7325024665036bd512a98de7db5ab9d5876f7b8d))
* **serve:** see late repairs of a rejected stylesheet ([#431](https://github.com/mokly-ai/mokly/issues/431)) ([6e2bef6](https://github.com/mokly-ai/mokly/commit/6e2bef6fa3951307cef4a69b2fcfeda505aab6af))
* **serve:** watch each link on the way to a reported folder ([#533](https://github.com/mokly-ai/mokly/issues/533)) ([2c293b4](https://github.com/mokly-ai/mokly/commit/2c293b4d05e0f5cf54390395a99a68a812ee315a))
* **serve:** watch the place that gives a dangling link its target ([#515](https://github.com/mokly-ai/mokly/issues/515)) ([3b2ce01](https://github.com/mokly-ai/mokly/commit/3b2ce018b8b729586cda6e5e06f6953bdf3dc95c))
* **sidecar:** convert each thrown value and path of a diagnostic in one place ([#461](https://github.com/mokly-ai/mokly/issues/461)) ([ed64f76](https://github.com/mokly-ai/mokly/commit/ed64f766af17417c937e1c420f98399564ff9d43))
* **sidecar:** find Tailwind plugins and aliased packages on the base ([#451](https://github.com/mokly-ai/mokly/issues/451)) ([443f536](https://github.com/mokly-ai/mokly/commit/443f536d12926dd2eb4b0fee8363880509c88421))
* **sidecar:** follow a deduped folder export after its file goes ([#505](https://github.com/mokly-ai/mokly/issues/505)) ([421aea9](https://github.com/mokly-ai/mokly/commit/421aea9117cee934204fad6726911b621c0461e6))
* **sidecar:** load a Storybook Vite setup on each supported Node release ([#463](https://github.com/mokly-ai/mokly/issues/463)) ([dabecf7](https://github.com/mokly-ai/mokly/commit/dabecf7b1e7c1f06aa3e3fe65df85e5301545669))
* **sidecar:** render nothing beside a loader that a failed story left ([#510](https://github.com/mokly-ai/mokly/issues/510)) ([997bd9f](https://github.com/mokly-ai/mokly/commit/997bd9f02b925ed3c30d8e5173067b63ff8a40d2))
* **sidecar:** resolve Tailwind's own imports on the comparison base ([#448](https://github.com/mokly-ai/mokly/issues/448)) ([35014f9](https://github.com/mokly-ai/mokly/commit/35014f93a71ea4eb7cada7bdb8050ab2756dbcda))
* **sidecar:** show edits of NODE_OPTIONS modules, and let them write ([#553](https://github.com/mokly-ai/mokly/issues/553)) ([6631652](https://github.com/mokly-ai/mokly/commit/66316525a694974617ed89df20245c342222d429))
* **sidecar:** start a base when NODE_OPTIONS names a package ([#543](https://github.com/mokly-ai/mokly/issues/543)) ([b82632a](https://github.com/mokly-ai/mokly/commit/b82632a631efb283b68652fbc9833e098190415c))
* **sidecar:** start a fresh worker when a package file of Vite is gone ([#500](https://github.com/mokly-ai/mokly/issues/500)) ([5e12dd3](https://github.com/mokly-ai/mokly/commit/5e12dd365abc4ecea78989ff5203ae9506f53438))
* **ui:** draw no focus outline around the main region ([#477](https://github.com/mokly-ai/mokly/issues/477)) ([8909dcb](https://github.com/mokly-ai/mokly/commit/8909dcbb9ec8b6b846e3319512293edea937059b))
* **viewer:** ask a host detail source once under StrictMode ([#558](https://github.com/mokly-ai/mokly/issues/558)) ([eb803d7](https://github.com/mokly-ai/mokly/commit/eb803d7d06579def17d6b4700af9d6ea3357894b))
* **viewer:** end an element scroll at a newer call between its steps ([#488](https://github.com/mokly-ai/mokly/issues/488)) ([17da394](https://github.com/mokly-ai/mokly/commit/17da394bcdb957fa3a184374ad65ef55a831530a))
* **viewer:** hide a retargeted marker until it is placed, and draw the pill's press in its frame ([#559](https://github.com/mokly-ai/mokly/issues/559)) ([864ac0b](https://github.com/mokly-ai/mokly/commit/864ac0bcdd2e1ca90d7fb2be7695eb0873859c4f))
* **viewer:** reject an element scroll with its own failed list ([#483](https://github.com/mokly-ai/mokly/issues/483)) ([2cfd657](https://github.com/mokly-ai/mokly/commit/2cfd6570d199e2fd95183b6cdbce069e48deb6e1))
* **viewer:** repair four small faults of the viewer ([#550](https://github.com/mokly-ai/mokly/issues/550)) ([db3b187](https://github.com/mokly-ai/mokly/commit/db3b1879d1b64aec41f09bc17f02d33a63b5aa0c))
* **vite:** accept a base file that the base setup writes itself ([#537](https://github.com/mokly-ai/mokly/issues/537)) ([fa01cc6](https://github.com/mokly-ai/mokly/commit/fa01cc641e9c97623616818abccfa4d8d4fbc1a2))
* **vite:** answer require.resolve with the folders of its caller ([#492](https://github.com/mokly-ai/mokly/issues/492)) ([5d60008](https://github.com/mokly-ai/mokly/commit/5d60008c1bb1298af5fb8bb92ff0bbc032d10d40))
* **vite:** give a base its own file when a project hook names one ([#546](https://github.com/mokly-ai/mokly/issues/546)) ([64b2787](https://github.com/mokly-ai/mokly/commit/64b27872c6d4142fe79e5a74f9d21a0fbbb945b7))
* **vite:** give a base the ignored build of an unchanged package ([#541](https://github.com/mokly-ai/mokly/issues/541)) ([32f97f4](https://github.com/mokly-ai/mokly/commit/32f97f449d306349d7094197ef53b6078645c597))
* **vite:** give a base the repository files that installed packages load ([#447](https://github.com/mokly-ai/mokly/issues/447)) ([6210fa5](https://github.com/mokly-ai/mokly/commit/6210fa5d50fa37745c610e65455dc5925c592958))
* **vite:** give a page the selected React in a package of the setup ([#507](https://github.com/mokly-ai/mokly/issues/507)) ([8bf28b2](https://github.com/mokly-ai/mokly/commit/8bf28b24c543fb386c9441ac3c21f3619095a1d4))
* **vite:** give equal builds equal keys with a PostCSS config ([#454](https://github.com/mokly-ai/mokly/issues/454)) ([9465c41](https://github.com/mokly-ai/mokly/commit/9465c41484822f9e97c68b5bd8b6f73329951899))
* **vite:** give packages the selected React on older Node ([#512](https://github.com/mokly-ai/mokly/issues/512)) ([f43404c](https://github.com/mokly-ai/mokly/commit/f43404c0eee99568d05ba39f57874add9352e11f))
* **vite:** keep base packages and late files with hooks of a project ([#544](https://github.com/mokly-ai/mokly/issues/544)) ([3190921](https://github.com/mokly-ai/mokly/commit/3190921bd9346f7363b4e28fcfad6893438ee7d1))
* **vite:** leave out a late module that its plugin removed ([#517](https://github.com/mokly-ai/mokly/issues/517)) ([c01df69](https://github.com/mokly-ai/mokly/commit/c01df696c9c81348ae07fed3c7763fa8b48f3331))
* **vite:** leave out a removed module when its maker runs again ([#520](https://github.com/mokly-ai/mokly/issues/520)) ([8bfe30a](https://github.com/mokly-ai/mokly/commit/8bfe30af86996cc501e67e7e451b3038514ce5ce))
* **vite:** let a config load a module that it makes and removes ([#540](https://github.com/mokly-ai/mokly/issues/540)) ([41506a7](https://github.com/mokly-ai/mokly/commit/41506a7dfa5ff25bbb8828ead71451dd76151362))
* **vite:** let a setup write the files it finds on newer Node ([#527](https://github.com/mokly-ai/mokly/issues/527)) ([cb4fbd9](https://github.com/mokly-ai/mokly/commit/cb4fbd9aac97b47e402a3f6dc1247e3129ccb050))
* **vite:** let a Storybook setup write the files that it finds ([#532](https://github.com/mokly-ai/mokly/issues/532)) ([8fc80c7](https://github.com/mokly-ai/mokly/commit/8fc80c70fcc9c68564d3f7a9ae568006da2854d7))
* **vite:** let module hooks answer the imports of a Vite config ([#538](https://github.com/mokly-ai/mokly/issues/538)) ([74f7eae](https://github.com/mokly-ai/mokly/commit/74f7eae9dac6bcac08187553fc4b19f3c93473a0))
* **vite:** load a builtin module that a project resolver names ([#501](https://github.com/mokly-ai/mokly/issues/501)) ([47c43c9](https://github.com/mokly-ai/mokly/commit/47c43c9f1189c7f65a8b1376f3691262433a6aa0))
* **vite:** load a config that declares its own require ([#514](https://github.com/mokly-ai/mokly/issues/514)) ([ff91a2c](https://github.com/mokly-ai/mokly/commit/ff91a2c9be409293f70359bde4697c79998b2872))
* **vite:** load a module that a package makes for a Vite base ([#519](https://github.com/mokly-ai/mokly/issues/519)) ([937f4dc](https://github.com/mokly-ai/mokly/commit/937f4dc37a2cbc59efd54264442fd0dfb3b42a9b))
* **vite:** load a PostCSS plugin that a config names as text on the base ([#472](https://github.com/mokly-ai/mokly/issues/472)) ([95891b0](https://github.com/mokly-ai/mokly/commit/95891b00f96ed56a8b3f0c40b477964297dd7d40))
* **vite:** load a TypeScript PostCSS config on the base ([#471](https://github.com/mokly-ai/mokly/issues/471)) ([a2fe17f](https://github.com/mokly-ai/mokly/commit/a2fe17fc208a1f81453fb697aca468382dd4124f))
* **vite:** load TypeScript packages of the workspace from a TypeScript PostCSS config ([#485](https://github.com/mokly-ai/mokly/issues/485)) ([4b9f131](https://github.com/mokly-ai/mokly/commit/4b9f13113c1a7d59422867ad4c2e1fe2840b710a))
* **vite:** name late modules by the address that Node loads ([#522](https://github.com/mokly-ai/mokly/issues/522)) ([0885980](https://github.com/mokly-ai/mokly/commit/0885980da050d39a220dc7e3779548a28a4819e4))
* **vite:** record the files that tsx loads under their real names ([#478](https://github.com/mokly-ai/mokly/issues/478)) ([cf1039f](https://github.com/mokly-ai/mokly/commit/cf1039f182eca7656a69b7f89b9b703f6af0ef4c))
* **vite:** render a base page whose late repository load differs ([#480](https://github.com/mokly-ai/mokly/issues/480)) ([7bbc83a](https://github.com/mokly-ai/mokly/commit/7bbc83a375fe5f1d4b423e898701fb95226f0771))
* **vite:** render again after an install changes a package ([#453](https://github.com/mokly-ai/mokly/issues/453)) ([654543d](https://github.com/mokly-ai/mokly/commit/654543d112e2ff3e14818bd071a0974ad058db12))
* **vite:** run project loaders for nested modules of a base ([#549](https://github.com/mokly-ai/mokly/issues/549)) ([0154512](https://github.com/mokly-ai/mokly/commit/015451217bd563607bb871447a37603fba0890ff))
* **vite:** see a React that a setup package loads by its path ([#525](https://github.com/mokly-ai/mokly/issues/525)) ([ced3a27](https://github.com/mokly-ai/mokly/commit/ced3a27e8ea3452c53fe460fcbfb51576d4447f9))
* **vite:** see the files that require.resolve finds before Node 24.15 ([#503](https://github.com/mokly-ai/mokly/issues/503)) ([9160ef5](https://github.com/mokly-ai/mokly/commit/9160ef55260dcef30db8b03f8ece65ce2f0855ce))
* **vite:** show a change of a setup file that a plugin reports ([#518](https://github.com/mokly-ai/mokly/issues/518)) ([13ef21c](https://github.com/mokly-ai/mokly/commit/13ef21cac9139a2daf310a4c9ec572db1c1e75e8))
* **vite:** show the message of a plain object that a plugin reports ([#547](https://github.com/mokly-ai/mokly/issues/547)) ([2787793](https://github.com/mokly-ai/mokly/commit/278779399f5a5fc16bafa17ded39386e3406914e))
* **vite:** treat files that a plugin requires for a module as inputs ([#502](https://github.com/mokly-ai/mokly/issues/502)) ([7e10bfd](https://github.com/mokly-ai/mokly/commit/7e10bfd931cde7a679ecfd7ff3149f308077f321))
* **vite:** treat modules that a stylesheet plugin requires as inputs ([#491](https://github.com/mokly-ai/mokly/issues/491)) ([3f400a7](https://github.com/mokly-ai/mokly/commit/3f400a7e3e6eaf753081d30cf877dbe79e60a4df))
* **vite:** use one package search for the copy and its inputs ([#466](https://github.com/mokly-ai/mokly/issues/466)) ([109ca3b](https://github.com/mokly-ai/mokly/commit/109ca3bf533cff63ce43dde1a260365fa858ff89))
* **vite:** watch the package behind a late `#` name and drop the query of newer `tsx` ([#536](https://github.com/mokly-ai/mokly/issues/536)) ([8445713](https://github.com/mokly-ai/mokly/commit/8445713fb81a45301cccd19903ffb43ee0a85a7f))
* **vite:** watch what selects a late module ([#526](https://github.com/mokly-ai/mokly/issues/526)) ([f2edfca](https://github.com/mokly-ai/mokly/commit/f2edfcadcff2d6bdddab09c7628d882e4baa8aa2))

## [0.35.0](https://github.com/mokly-ai/mokly/compare/v0.34.0...v0.35.0) (2026-12-30)


### ⚠ BREAKING CHANGES

* **viewer:** `CompareModes` of `@mokly/ui/compare-modes` no longer takes `frame`, `frames`, `frameHref`, and `onFrame`, and `CompareFrame` is gone. Side by side shows a pair for every shown frame.
* **viewer:** `panelTab` and `onPanelTabChange` of `MoklyViewer` no longer take or give `"changes"`. Use `"browse"`. `@mokly/ui/changes-panel` and `@mokly/ui/compared-rail` are gone. Use `@mokly/ui/changes-section`.
* **viewer:** `g` opens the Changes tab in place of `c`. The viewer leaves out a host key named `g`, and `c` is free for a host.
* **ui:** AgentStartSteps requires words, the word of each state. The Step and StepState types of @mokly/ui/step-list replace AgentStartStep and AgentStepState.
* **app:** @mokly/ui removes AgentPopoverStatus and the popover prop of AgentComposer. They drew only the "Coming soon" popover, which the file picker replaces.

### Features

* **app:** attach files to a message to the agent ([#187](https://github.com/mokly-ai/mokly/issues/187)) ([4928b9b](https://github.com/mokly-ai/mokly/commit/4928b9b7392c8120c258e3bd979499b0a2f33386))
* **app:** introduce threads, named pieces of work on a branch ([#388](https://github.com/mokly-ai/mokly/issues/388)) ([e46e61a](https://github.com/mokly-ai/mokly/commit/e46e61a70b4554135599ed15cca85c1afc93d40d))
* **ui:** say the state of each step in the step lists ([#224](https://github.com/mokly-ai/mokly/issues/224)) ([5781f7d](https://github.com/mokly-ai/mokly/commit/5781f7d5e98886cc4b08915f3ec42fe0688398f4))
* **viewer:** highlight the components of a use case ([#317](https://github.com/mokly-ai/mokly/issues/317)) ([23e36c1](https://github.com/mokly-ai/mokly/commit/23e36c144edc7ea9b84d76cee96fc2ff4ce67ab1))
* **viewer:** keep the old preview until the new screen paints ([#266](https://github.com/mokly-ai/mokly/issues/266)) ([07f623a](https://github.com/mokly-ai/mokly/commit/07f623a3a3ab8fb9c7685c41b1aa3c324f1d50cd))
* **viewer:** key the viewer by commit, with live screens on demand ([#208](https://github.com/mokly-ai/mokly/issues/208)) ([50ce0b5](https://github.com/mokly-ai/mokly/commit/50ce0b53a8cd2530a8d902edb60f56c017d9387a))
* **viewer:** load a screen when the reader points at its link ([#332](https://github.com/mokly-ai/mokly/issues/332)) ([bb229aa](https://github.com/mokly-ai/mokly/commit/bb229aab2dd216d93347a78e84fa2d0b488fe746))
* **viewer:** move the comparison into the Browse tab ([#191](https://github.com/mokly-ai/mokly/issues/191)) ([00c0169](https://github.com/mokly-ai/mokly/commit/00c0169150ac1b1f6e075d20a26d8f63cd4bcc09))
* **viewer:** open Comments with c and Changes with g ([#178](https://github.com/mokly-ai/mokly/issues/178)) ([bedbc00](https://github.com/mokly-ai/mokly/commit/bedbc00d3c8625aefdf3433c8a8573bd2bcbe108))
* **viewer:** show a Side by side pair for every shown frame ([#221](https://github.com/mokly-ai/mokly/issues/221)) ([21b8a0c](https://github.com/mokly-ai/mokly/commit/21b8a0c88c1107b8de12ed18a25a7495d0e74e54))


### Bug Fixes

* **agent-tab:** announce Working once when work starts ([#236](https://github.com/mokly-ai/mokly/issues/236)) ([669a618](https://github.com/mokly-ai/mokly/commit/669a61828163254efd263f13c25214f0a4a30c0a))
* **app,site:** keep the list role of lists without markers ([#329](https://github.com/mokly-ai/mokly/issues/329)) ([284b7f6](https://github.com/mokly-ai/mokly/commit/284b7f67548aec93c94c7cd9ab4252bfad674048))
* **app:** lay the neutral Overlay scrim behind every dialog and panel ([#159](https://github.com/mokly-ai/mokly/issues/159)) ([ca82286](https://github.com/mokly-ai/mokly/commit/ca82286386be9ef022b46d25d061ac7a1e131c65))
* **build:** print every warning of an attempt in one list ([#359](https://github.com/mokly-ai/mokly/issues/359)) ([8da8f8c](https://github.com/mokly-ai/mokly/commit/8da8f8c4b12914b79e22059c24fb575fcc88b4b9))
* **cli:** build publish output in the exact temporary folder ([#378](https://github.com/mokly-ai/mokly/issues/378)) ([8af9374](https://github.com/mokly-ai/mokly/commit/8af93746c010ce236e6a45b38ea8cd841bb98549))
* **cli:** clear redrawn rows and detach the browser opener of Serve ([#198](https://github.com/mokly-ai/mokly/issues/198)) ([2ab0724](https://github.com/mokly-ai/mokly/commit/2ab0724ef4e0aae180f31d7e91a7cf0951a48538))
* **cli:** end a stuck publish at a later signal and restore the login terminal ([#355](https://github.com/mokly-ai/mokly/issues/355)) ([38472e3](https://github.com/mokly-ai/mokly/commit/38472e3a08f4b644c3f9e86846363bc25b906db8))
* **cli:** give a Windows console its own input mode back ([51a90f9](https://github.com/mokly-ai/mokly/commit/51a90f95f56c91207cdbfc25f6217c4bdfe9b403))
* **cli:** hide a secret that a combined failure's text splits ([#192](https://github.com/mokly-ai/mokly/issues/192)) ([bba4f78](https://github.com/mokly-ai/mokly/commit/bba4f785cd82c65aa6fce28582ea62ec67835ad2))
* **cli:** hide secrets that recovery and comparison lines split ([#195](https://github.com/mokly-ai/mokly/issues/195)) ([9c9a4d8](https://github.com/mokly-ai/mokly/commit/9c9a4d88199a9e8de732168afb26e0287ab83fb5))
* **cli:** keep a line feed of a value inside its diagnostic cause ([51a90f9](https://github.com/mokly-ai/mokly/commit/51a90f95f56c91207cdbfc25f6217c4bdfe9b403))
* **cli:** keep an explicit publish key away from proxies on loopback ([#379](https://github.com/mokly-ai/mokly/issues/379)) ([500ec78](https://github.com/mokly-ai/mokly/commit/500ec7887199a8a6ddea55d3291477970cf0d550))
* **cli:** keep the dependency warning of a failed base ([c9044b0](https://github.com/mokly-ai/mokly/commit/c9044b001a084f288a6abca3122e5dc72e8b4dd8))
* **cli:** keep the progress line on one row of each terminal ([#440](https://github.com/mokly-ai/mokly/issues/440)) ([43e7c57](https://github.com/mokly-ai/mokly/commit/43e7c577561cda3664e7c547d365583bb0f8d4fa))
* **cli:** name the true fault in publish and login errors ([#364](https://github.com/mokly-ai/mokly/issues/364)) ([51a90f9](https://github.com/mokly-ai/mokly/commit/51a90f95f56c91207cdbfc25f6217c4bdfe9b403))
* **cli:** print control errors that differ only in white space once ([#263](https://github.com/mokly-ai/mokly/issues/263)) ([3edbfcc](https://github.com/mokly-ai/mokly/commit/3edbfccffcccf1da56191acaf174b8178964cbd6))
* **cli:** repair first builds that start together and publish's end ([#376](https://github.com/mokly-ai/mokly/issues/376)) ([597a5db](https://github.com/mokly-ai/mokly/commit/597a5db8598bf5f908ed1f62e248e83c774ca6f5))
* **compare:** compare srcdoc documents in canonical form ([#417](https://github.com/mokly-ai/mokly/issues/417)) ([50db5d9](https://github.com/mokly-ai/mokly/commit/50db5d92132f296b5c2cc160915f9c8623dbf0f0))
* **compare:** compare the files of a moved entry at each place that loads them ([#248](https://github.com/mokly-ai/mokly/issues/248)) ([28843c2](https://github.com/mokly-ai/mokly/commit/28843c2eafa8275f4340230ba6106c9c8473aa59))
* **compare:** count the files of an ignore region that one side lacks ([#196](https://github.com/mokly-ai/mokly/issues/196)) ([75bdb95](https://github.com/mokly-ai/mokly/commit/75bdb95864ef62b3d130a7683ff9e459ed5bf0e2))
* **compare:** find every changed stylesheet that a view shows ([#185](https://github.com/mokly-ai/mokly/issues/185)) ([559182d](https://github.com/mokly-ai/mokly/commit/559182d1713c5de843e096249a0cb97b46e610d3))
* **compare:** omit usage lists that a comparison cannot prove ([bf1c88e](https://github.com/mokly-ai/mokly/commit/bf1c88e488e2b0bdfb526f55566a136f5d2f3b39))
* **compare:** read package layouts from shared tsconfig files ([#232](https://github.com/mokly-ai/mokly/issues/232)) ([284497e](https://github.com/mokly-ai/mokly/commit/284497ecbb58a602017baeb7b1fd54e3fba697f4))
* **compare:** show the right consumers of removed entries ([#372](https://github.com/mokly-ai/mokly/issues/372)) ([bf1c88e](https://github.com/mokly-ai/mokly/commit/bf1c88e488e2b0bdfb526f55566a136f5d2f3b39))
* **compare:** stop a base install near its byte bound ([#428](https://github.com/mokly-ai/mokly/issues/428)) ([49c378a](https://github.com/mokly-ai/mokly/commit/49c378a41e5583bc4d24f017f32293f2155e38e4))
* **compare:** stop false rows and false moves from authored frames ([#213](https://github.com/mokly-ai/mokly/issues/213)) ([7e96e01](https://github.com/mokly-ai/mokly/commit/7e96e010b8d0176aa137ecc595581e50d180e904))
* **connect:** search package roots from the configuration folder ([#325](https://github.com/mokly-ai/mokly/issues/325)) ([eeb290c](https://github.com/mokly-ai/mokly/commit/eeb290c6917b74130ed5a9044dc818fd2f4cdbf8))
* **connect:** send the code for a loopback endpoint past the proxy ([#401](https://github.com/mokly-ai/mokly/issues/401)) ([22e6bc2](https://github.com/mokly-ai/mokly/commit/22e6bc2adf7bab386da904145d7e631f771529a0))
* **css:** drop each delivered stylesheet by its physical file ([ddb5cbb](https://github.com/mokly-ai/mokly/commit/ddb5cbb8f2390c1c30a5a07ed71e7f657d9b340d))
* **css:** follow committed links on the base side of a stylesheet ([#354](https://github.com/mokly-ai/mokly/issues/354)) ([7300d5e](https://github.com/mokly-ai/mokly/commit/7300d5e3f494beeabe174fd1f93b29ce8f21a4ed))
* **css:** import the own package by name, and a folder by its end slash ([#330](https://github.com/mokly-ai/mokly/issues/330)) ([a96185b](https://github.com/mokly-ai/mokly/commit/a96185b6a36b304ac04ad78e94e17dea79c056b3))
* **css:** keep a package import in an installation outside the repository ([#336](https://github.com/mokly-ai/mokly/issues/336)) ([21d869a](https://github.com/mokly-ai/mokly/commit/21d869ab695767ffbfab6d82bcf0a890d2343324))
* **css:** read a folder's own manifest for a stylesheet import ([#306](https://github.com/mokly-ai/mokly/issues/306)) ([bc54f32](https://github.com/mokly-ai/mokly/commit/bc54f320dc83d5ff43d9ba34cda9b25022d5222e))
* **css:** read the index files of a folder export as esbuild does ([#286](https://github.com/mokly-ai/mokly/issues/286)) ([0d8fc85](https://github.com/mokly-ai/mokly/commit/0d8fc851fb72d57c7731ca4aadc5809ba1794949))
* **css:** repair and report each failed stylesheet ([#276](https://github.com/mokly-ai/mokly/issues/276)) ([4507145](https://github.com/mokly-ai/mokly/commit/4507145747b8768d9e6bd196b19d601cdf94575c))
* **css:** select package exports by esbuild's key and path rules ([#241](https://github.com/mokly-ai/mokly/issues/241)) ([320c79a](https://github.com/mokly-ai/mokly/commit/320c79ae6075a78f79ca8fe271463b03be9961e7))
* **css:** start a package import from the real path of the stylesheet ([#337](https://github.com/mokly-ai/mokly/issues/337)) ([71ef30f](https://github.com/mokly-ai/mokly/commit/71ef30f9d84b9d0cba8d5a6b15109a6669e111cf))
* **css:** start a relative import from the real path of the stylesheet ([#333](https://github.com/mokly-ai/mokly/issues/333)) ([4eace87](https://github.com/mokly-ai/mokly/commit/4eace879c8522a0edb6b07dd7123b718ccf9286c))
* **css:** start an asset URL from the real path of the stylesheet ([#338](https://github.com/mokly-ai/mokly/issues/338)) ([2200af6](https://github.com/mokly-ai/mokly/commit/2200af6bd104b1f2a1bd99cf5824acb25062f022))
* **css:** stop a stylesheet import at a blocked package export ([#234](https://github.com/mokly-ai/mokly/issues/234)) ([466fa51](https://github.com/mokly-ai/mokly/commit/466fa512b28e57cd23b5accc901b87bbf500e08a))
* **deps:** resolve dependency audit findings ([#445](https://github.com/mokly-ai/mokly/issues/445)) ([631d3d5](https://github.com/mokly-ai/mokly/commit/631d3d5b99212e72e8f620961b8356551459c160))
* **frame:** keep frame inspection after a cached return ([#408](https://github.com/mokly-ai/mokly/issues/408)) ([bc77b19](https://github.com/mokly-ai/mokly/commit/bc77b19e6b60894f887b7a64d70ab42233da9cd0))
* **frame:** keep the highlight mode through a failed measurement ([#272](https://github.com/mokly-ai/mokly/issues/272)) ([2f2c89f](https://github.com/mokly-ai/mokly/commit/2f2c89f18b9cfaf7e67dc284c7484eb7705ed3f9))
* **frame:** make highlight boxes and scrolls follow what the page shows ([#226](https://github.com/mokly-ai/mokly/issues/226)) ([91ccc4d](https://github.com/mokly-ai/mokly/commit/91ccc4d068e126d6ed5272321b44e9b9c8644734))
* **frame:** read DOM properties past form controls ([#260](https://github.com/mokly-ai/mokly/issues/260)) ([1343ac5](https://github.com/mokly-ai/mokly/commit/1343ac588351e877e1321c5c6b9a6efb528d18d9))
* **frame:** read the preview document past named elements ([#279](https://github.com/mokly-ai/mokly/issues/279)) ([3357e02](https://github.com/mokly-ai/mokly/commit/3357e02c896acbad82bfdf573f24c3e2053fff1b))
* **frame:** treat equivalent key names alike in frames ([5c5a04a](https://github.com/mokly-ai/mokly/commit/5c5a04a35a853757d8dd3274e3df0b2afd8a884b))
* **git:** convert base sources in a private folder of the cache ([#384](https://github.com/mokly-ai/mokly/issues/384)) ([78b6d30](https://github.com/mokly-ai/mokly/commit/78b6d30d1f068819c541ba1f5863ca73445a7a32))
* **git:** find ignored modules in each spelling and in a large index ([#435](https://github.com/mokly-ai/mokly/issues/435)) ([43f9d9f](https://github.com/mokly-ai/mokly/commit/43f9d9f31ed78d235719dc109f41f8b255010af7))
* **graph:** give a hint in an authored document no evidence ([7e96e01](https://github.com/mokly-ai/mokly/commit/7e96e010b8d0176aa137ecc595581e50d180e904))
* **html:** keep a shadow template on its host in misnested markup ([#377](https://github.com/mokly-ai/mokly/issues/377)) ([6093a9e](https://github.com/mokly-ai/mokly/commit/6093a9edf6465b3d54499cebb52c595844c82a04))
* **html:** publish Review-ignore content as without the region ([#380](https://github.com/mokly-ai/mokly/issues/380)) ([6109adc](https://github.com/mokly-ai/mokly/commit/6109adc9897304c6e096e0513eaee9b35519a762))
* **install-roots:** keep the last value of a repeated key ([#339](https://github.com/mokly-ai/mokly/issues/339)) ([218b32d](https://github.com/mokly-ai/mokly/commit/218b32df456d2964b5a9d1e767ba4b773818784e))
* **mcp:** delete each browser file and keep the slot of a picture ([#411](https://github.com/mokly-ai/mokly/issues/411)) ([ad3f301](https://github.com/mokly-ai/mokly/commit/ad3f301f418cf2fcab032e4a3f61132677ef9f8b))
* **mcp:** end and cancel while a client does not read an answer ([#386](https://github.com/mokly-ai/mokly/issues/386)) ([e6cbe15](https://github.com/mokly-ai/mokly/commit/e6cbe157559cb5813e770689a12e0c864ac51507))
* **mcp:** keep browser files out of the checkout and redact panics ([#402](https://github.com/mokly-ai/mokly/issues/402)) ([2645094](https://github.com/mokly-ai/mokly/commit/26450942b76cff55ea63f09b09b78a961af2111c))
* **mcp:** keep each picture retry inside its 120-second limit ([#214](https://github.com/mokly-ai/mokly/issues/214)) ([22167c3](https://github.com/mokly-ai/mokly/commit/22167c3cbc8d3790d3e65841e7a27582bb66e050))
* **mcp:** keep the slot of a picture until its browser has ended ([ad3f301](https://github.com/mokly-ai/mokly/commit/ad3f301f418cf2fcab032e4a3f61132677ef9f8b))
* **mcp:** make the temporary folder of a picture browser in its profile ([ad3f301](https://github.com/mokly-ai/mokly/commit/ad3f301f418cf2fcab032e4a3f61132677ef9f8b))
* **mokly:** name the module that throws in a Vite setup error ([#371](https://github.com/mokly-ai/mokly/issues/371)) ([2cb3ca2](https://github.com/mokly-ai/mokly/commit/2cb3ca2d88d6cc5ad7e4c5edd25f13b666bd02d5))
* name the right paths and modules in config and compile errors ([#202](https://github.com/mokly-ai/mokly/issues/202)) ([c33bf72](https://github.com/mokly-ai/mokly/commit/c33bf7252b1c2c0a38e8829ae7b16837f3e6a3a3))
* **publish:** accept a reservation folder that moves during the check ([2645094](https://github.com/mokly-ai/mokly/commit/26450942b76cff55ea63f09b09b78a961af2111c))
* **publish:** name the branch, base ref or config path that the upload cannot hold ([#353](https://github.com/mokly-ai/mokly/issues/353)) ([d8f866e](https://github.com/mokly-ai/mokly/commit/d8f866ec94321259774c14e46d16fdc3055509e2))
* **publish:** wait for open reads before the build is deleted ([#370](https://github.com/mokly-ai/mokly/issues/370)) ([dc8b587](https://github.com/mokly-ai/mokly/commit/dc8b587af3bc99ca2204317880f4061a1fa2ceea))
* **render:** check base-only reads through workspace links ([#247](https://github.com/mokly-ai/mokly/issues/247)) ([1131d9c](https://github.com/mokly-ai/mokly/commit/1131d9ca0d553c2f5678b8b4a9e216de743d4029))
* **render:** count the names that a template import reaches through a link ([#441](https://github.com/mokly-ai/mokly/issues/441)) ([9e4ffbc](https://github.com/mokly-ai/mokly/commit/9e4ffbc9f24bbc04ddf313e258dda8b3c51050fa))
* **render:** fail a page that hides an error of Mokly's own code ([#395](https://github.com/mokly-ai/mokly/issues/395)) ([b2c59bc](https://github.com/mokly-ai/mokly/commit/b2c59bcee2831d283d437b97bb75d0f5af0918ed))
* **render:** fail a render that hides an error of Mokly's own code ([#390](https://github.com/mokly-ai/mokly/issues/390)) ([15e125a](https://github.com/mokly-ai/mokly/commit/15e125a4dff34e6e099a19009eb9eb2e48d3ca2b))
* **render:** find a renderer by the name that its module graph gives it ([ddb5cbb](https://github.com/mokly-ai/mokly/commit/ddb5cbb8f2390c1c30a5a07ed71e7f657d9b340d))
* **render:** give linked roots their imported CSS and stable keys ([#442](https://github.com/mokly-ai/mokly/issues/442)) ([feedac9](https://github.com/mokly-ai/mokly/commit/feedac987af297cc7463f0a5551a01ea5b96a111))
* **render:** keep renderer CSS and drop linked preview CSS once ([#186](https://github.com/mokly-ai/mokly/issues/186)) ([ddb5cbb](https://github.com/mokly-ai/mokly/commit/ddb5cbb8f2390c1c30a5a07ed71e7f657d9b340d))
* **render:** keep the checkout folder out of whole-bundle keys ([#436](https://github.com/mokly-ai/mokly/issues/436)) ([198ffb0](https://github.com/mokly-ai/mokly/commit/198ffb02b27d9b9201a37498b3c16583c3e2bb24))
* **serve:** compare a partial PostCSS read by the bytes it asked for ([#293](https://github.com/mokly-ai/mokly/issues/293)) ([50ec425](https://github.com/mokly-ai/mokly/commit/50ec4259aea4ba55c7c17aaa7ccf17c90768d578))
* **serve:** drop the discovery directories of earlier configurations ([#399](https://github.com/mokly-ai/mokly/issues/399)) ([d8488f9](https://github.com/mokly-ai/mokly/commit/d8488f9a025294ca319e5f23731d5526b8582c1a))
* **serve:** end the rebuilds of a main.* that writes its own input ([#433](https://github.com/mokly-ai/mokly/issues/433)) ([2f13a48](https://github.com/mokly-ai/mokly/commit/2f13a484d1bf8ce608b739659efefc29d9ae00e0))
* **serve:** follow each link that leads to a Storybook folder ([#305](https://github.com/mokly-ai/mokly/issues/305)) ([4479335](https://github.com/mokly-ai/mokly/commit/447933543914c261644a6d55f2d1f410e58f8ff7))
* **serve:** keep a late probe refusal across a rebuild ([#203](https://github.com/mokly-ai/mokly/issues/203)) ([780f873](https://github.com/mokly-ai/mokly/commit/780f87397e74b75514d0975952ab2bdd7ff077e7))
* **serve:** keep base view reads off the foreground render workers ([#209](https://github.com/mokly-ai/mokly/issues/209)) ([01e434d](https://github.com/mokly-ai/mokly/commit/01e434db928e11399c26d38af0ff86cd23fa23a7))
* **serve:** keep one stylesheet from mixing two Storybook setups ([4479335](https://github.com/mokly-ai/mokly/commit/447933543914c261644a6d55f2d1f410e58f8ff7))
* **serve:** keep the files a stopped main.* load read ([#422](https://github.com/mokly-ai/mokly/issues/422)) ([f0ff055](https://github.com/mokly-ai/mokly/commit/f0ff055867371af61ef36e10d62e0e97258d81ed))
* **serve:** leave the private reservation folder out of the watch ([2645094](https://github.com/mokly-ai/mokly/commit/26450942b76cff55ea63f09b09b78a961af2111c))
* **serve:** never show a base render as a page of the working tree ([#199](https://github.com/mokly-ai/mokly/issues/199)) ([babaf29](https://github.com/mokly-ai/mokly/commit/babaf299141540558521c01ab8e38dd7ca48762f))
* **serve:** notice files replaced between their read and the watch ([#220](https://github.com/mokly-ai/mokly/issues/220)) ([91b1aa9](https://github.com/mokly-ai/mokly/commit/91b1aa93d73543ab596de2ca8d9fb30ec699f175))
* **serve:** notice installs that finish while Serve prepares ([#210](https://github.com/mokly-ai/mokly/issues/210)) ([21bc213](https://github.com/mokly-ai/mokly/commit/21bc213ccc64b312ec757aebfaae083d6467f99d))
* **serve:** prepare the base again when a linked file that its PostCSS read changes ([#259](https://github.com/mokly-ai/mokly/issues/259)) ([43c2db1](https://github.com/mokly-ai/mokly/commit/43c2db19390696e70dcc21530f2f2cc85881742f))
* **serve:** print each base diagnostic and each failed render ([#358](https://github.com/mokly-ai/mokly/issues/358)) ([ddae0ee](https://github.com/mokly-ai/mokly/commit/ddae0ee1eb72b80988b812a1fe5786311c1b5b4f))
* **serve:** publish a layout edit saved during a Vite compile ([#310](https://github.com/mokly-ai/mokly/issues/310)) ([cd63df9](https://github.com/mokly-ai/mokly/commit/cd63df939bfc092e47dd267190c8b2b4b2dd545f))
* **serve:** rebuild when a missing import target appears ([#253](https://github.com/mokly-ai/mokly/issues/253)) ([3be23b4](https://github.com/mokly-ai/mokly/commit/3be23b440cc2e80a78a5e21932d4c47e827bd7c9))
* **serve:** reuse the CSS of a Storybook folder linked in node_modules ([#307](https://github.com/mokly-ai/mokly/issues/307)) ([aca417b](https://github.com/mokly-ai/mokly/commit/aca417ba5b8c72691c8bba4ce7a7df65b0490060))
* **server:** print each failure that Serve lost ([#363](https://github.com/mokly-ai/mokly/issues/363)) ([c9044b0](https://github.com/mokly-ai/mokly/commit/c9044b001a084f288a6abca3122e5dc72e8b4dd8))
* **serve:** see hidden folder moves and moves behind rule links ([#365](https://github.com/mokly-ai/mokly/issues/365)) ([0619641](https://github.com/mokly-ai/mokly/commit/06196412dfc0170dbaf382e327695049575d87bf))
* **serve:** see moved parents of watch roots and drop late outside links ([#349](https://github.com/mokly-ai/mokly/issues/349)) ([c3940c5](https://github.com/mokly-ai/mokly/commit/c3940c5bd6761ed12143c5be94b5495e040e0e62))
* **serve:** see repairs in reported folders and after a good bundle ([#409](https://github.com/mokly-ai/mokly/issues/409)) ([d374b3d](https://github.com/mokly-ai/mokly/commit/d374b3ddb083d64878d3ae45c60d75580643e6e3))
* **serve:** see repairs of Storybook links and failed builds ([#366](https://github.com/mokly-ai/mokly/issues/366)) ([fb9ec70](https://github.com/mokly-ai/mokly/commit/fb9ec70e85942c59a2652f352b1938446af172f7))
* **serve:** see the repair of a failed bundle or PostCSS request ([#294](https://github.com/mokly-ai/mokly/issues/294)) ([4b64e3d](https://github.com/mokly-ai/mokly/commit/4b64e3db00559cc570c90f0de17714c2ec6f51ab))
* **serve:** send the framing policy with a 304 of an HTML file ([#206](https://github.com/mokly-ai/mokly/issues/206)) ([58f3b76](https://github.com/mokly-ai/mokly/commit/58f3b7686320d662c11c07a3adf544335da2fb71))
* **serve:** show a save that lands during a Vite request ([#342](https://github.com/mokly-ai/mokly/issues/342)) ([01d4062](https://github.com/mokly-ai/mokly/commit/01d4062fc45ccdf8235ae62c471bf8871c6f71ac))
* **serve:** stop a failed rebuild that starts itself, and see a missing configured file ([#302](https://github.com/mokly-ai/mokly/issues/302)) ([4728bc8](https://github.com/mokly-ai/mokly/commit/4728bc88dde2988c32a01b41ae80270e04fb6058))
* **serve:** stop file work at once, answer HEAD and 304 without a copy ([#394](https://github.com/mokly-ai/mokly/issues/394)) ([51ce30d](https://github.com/mokly-ai/mokly/commit/51ce30d6070dec8a3c9e2e502d42b53703e51911))
* **serve:** stop the loop of requests that write one layout file ([#346](https://github.com/mokly-ai/mokly/issues/346)) ([57957c1](https://github.com/mokly-ai/mokly/commit/57957c1c1203fa547a41a15e1aba6c82b7afdaf9))
* **serve:** stop the loop of stylesheets that share a lookup directory ([#290](https://github.com/mokly-ai/mokly/issues/290)) ([da30a45](https://github.com/mokly-ai/mokly/commit/da30a453aa57c41704dd563179988d1c84311695))
* **serve:** watch a file that blocks the way to a Storybook folder ([#350](https://github.com/mokly-ai/mokly/issues/350)) ([ef1d55a](https://github.com/mokly-ai/mokly/commit/ef1d55a68d4b828d5393cd4e4a79eca8afe5b1b2))
* **serve:** watch installed modules at their real paths ([#193](https://github.com/mokly-ai/mokly/issues/193)) ([b44b53f](https://github.com/mokly-ai/mokly/commit/b44b53f511195061c8c5f80488b371174d3c6409))
* **serve:** watch the files that a failed framework lookup read ([#434](https://github.com/mokly-ai/mokly/issues/434)) ([b80d8e2](https://github.com/mokly-ai/mokly/commit/b80d8e228a1ccd2ed9f9f6d27723d13d827191e3))
* **serve:** watch the files that repair a failed Vite stylesheet ([#321](https://github.com/mokly-ai/mokly/issues/321)) ([cf40ad3](https://github.com/mokly-ai/mokly/commit/cf40ad37979464e51c815cced427acbbe1cb9488))
* **serve:** watch the target of a failed Vite import ([#303](https://github.com/mokly-ai/mokly/issues/303)) ([84dec39](https://github.com/mokly-ai/mokly/commit/84dec39cec0048376a2f3a8fe22f84e5376cd749))
* **sidecar:** accept a suffix on a JavaScript import ([#295](https://github.com/mokly-ai/mokly/issues/295)) ([a5d9842](https://github.com/mokly-ai/mokly/commit/a5d9842e7532b7b09814b892cb0549caf4584d04))
* **sidecar:** build and serve with Storybook files linked from outside ([#271](https://github.com/mokly-ai/mokly/issues/271)) ([8ad0c86](https://github.com/mokly-ai/mokly/commit/8ad0c8628ce95d15f9d560526eab39e62074e1f9))
* **sidecar:** build with Vite 8.4 and later ([#444](https://github.com/mokly-ai/mokly/issues/444)) ([5a47bdc](https://github.com/mokly-ai/mokly/commit/5a47bdc91cec460f7fb863990684ab8b4b4be886))
* **sidecar:** bundle a template import that adds an attribute ([#418](https://github.com/mokly-ai/mokly/issues/418)) ([36b9d13](https://github.com/mokly-ai/mokly/commit/36b9d13e2a26cf67ba4ebb62158b549a1f901f74))
* **sidecar:** compile again when a link, PnP or letter-case change wins an import ([#250](https://github.com/mokly-ai/mokly/issues/250)) ([9fada3f](https://github.com/mokly-ai/mokly/commit/9fada3f76c5ae0c3e67b0735d2ce1a7222bf66d6))
* **sidecar:** end marked folder reuse when a skipped candidate can win ([#189](https://github.com/mokly-ai/mokly/issues/189)) ([8dd9a7d](https://github.com/mokly-ai/mokly/commit/8dd9a7d863cb120fe19a8da36c740301e9f78969))
* **sidecar:** end reuse when an earlier file of a Yarn PnP package appears ([#285](https://github.com/mokly-ai/mokly/issues/285)) ([9ba369a](https://github.com/mokly-ai/mokly/commit/9ba369ab68885d105401bfb5041edb33907358e8))
* **sidecar:** end reuse when an earlier style or folder entry file appears ([#275](https://github.com/mokly-ai/mokly/issues/275)) ([53ca640](https://github.com/mokly-ai/mokly/commit/53ca6408c558992e7e45e4029fd25801f33802b8))
* **sidecar:** follow a link to the folder of a template import ([#437](https://github.com/mokly-ai/mokly/issues/437)) ([5f7436b](https://github.com/mokly-ai/mokly/commit/5f7436b0f97266d6da5cfffa923da5d38e17349a))
* **sidecar:** follow workspace layout edits in the Vite worker ([#282](https://github.com/mokly-ai/mokly/issues/282)) ([781b90c](https://github.com/mokly-ai/mokly/commit/781b90cc8b5b74f977e45548ef4404b304f24cef))
* **sidecar:** give a listener the session of the running render ([#406](https://github.com/mokly-ai/mokly/issues/406)) ([897d3d4](https://github.com/mokly-ai/mokly/commit/897d3d46cebb6fb951b44711da68b104a2cf49bd))
* **sidecar:** give each Vite request only its own lookups ([#229](https://github.com/mokly-ai/mokly/issues/229)) ([2af0288](https://github.com/mokly-ai/mokly/commit/2af0288eacf3c95d492b867b2de38c9252077c01))
* **sidecar:** give nested renders the same instance ids at each render ([#414](https://github.com/mokly-ai/mokly/issues/414)) ([8cfbb36](https://github.com/mokly-ai/mokly/commit/8cfbb36dc21d36ecb4adad5d89d0b4097da445ed))
* **sidecar:** give the module graph the files of a template import ([#425](https://github.com/mokly-ai/mokly/issues/425)) ([21d9399](https://github.com/mokly-ai/mokly/commit/21d939926305a0a35b094c13d48352f76b30e75e))
* **sidecar:** give the uses of nested slots their own ids ([#261](https://github.com/mokly-ai/mokly/issues/261)) ([ce57c87](https://github.com/mokly-ai/mokly/commit/ce57c87076d6bf22df9349ff479df1d7c27c6e3e))
* **sidecar:** keep a wrapper's key after a spread ([#225](https://github.com/mokly-ai/mokly/issues/225)) ([47badb3](https://github.com/mokly-ai/mokly/commit/47badb3a9e5588cde508ca472f9ed3a86846a72a))
* **sidecar:** keep an error of a story component's props with its author ([#405](https://github.com/mokly-ai/mokly/issues/405)) ([de9d0db](https://github.com/mokly-ai/mokly/commit/de9d0db72aeccdf6ceafd33eb61d1650661279c2))
* **sidecar:** keep detached renders and ignored getters from failing ([#204](https://github.com/mokly-ai/mokly/issues/204)) ([e9a0e62](https://github.com/mokly-ai/mokly/commit/e9a0e62819d7d6b525ee0790d52981a9e8ce1a82))
* **sidecar:** keep each ending sidecar under stop control until it exits ([#392](https://github.com/mokly-ai/mokly/issues/392)) ([fe664ea](https://github.com/mokly-ai/mokly/commit/fe664eaa0742012f23ddfcb64d6081117f761bc9))
* **sidecar:** keep esbuild's default conditions when none are set ([#230](https://github.com/mokly-ai/mokly/issues/230)) ([97f90ce](https://github.com/mokly-ai/mokly/commit/97f90ce26c43f6dce6ffa9e68ed39df50cfffc0c))
* **sidecar:** keep JSX locations after early hooks and in query variants ([#312](https://github.com/mokly-ai/mokly/issues/312)) ([82df084](https://github.com/mokly-ai/mokly/commit/82df0846755f3279ce03ba42e3920335850470df))
* **sidecar:** keep JSX locations after later Vite plugins ([#296](https://github.com/mokly-ai/mokly/issues/296)) ([2182c77](https://github.com/mokly-ai/mokly/commit/2182c7755315d5d2e819b790db824188d4fca576))
* **sidecar:** keep the checkout path out of Vite file URLs ([#427](https://github.com/mokly-ai/mokly/issues/427)) ([3fa4662](https://github.com/mokly-ai/mokly/commit/3fa4662bd0d0d3a0c03890d7ee00aa9224168219))
* **sidecar:** keep the original object of function components from a factory ([#255](https://github.com/mokly-ai/mokly/issues/255)) ([683e978](https://github.com/mokly-ai/mokly/commit/683e9780ab89aa99e768e49cd135f6b4d236f501))
* **sidecar:** keep the reuse when a manifest or configuration is no file ([#308](https://github.com/mokly-ai/mokly/issues/308)) ([1746460](https://github.com/mokly-ai/mokly/commit/174646047b1c2027030022a71c6903a135037670))
* **sidecar:** keep the Vite setup when an unrelated file appears ([1d675df](https://github.com/mokly-ai/mokly/commit/1d675df748ef91015eb0e0407d49d2816d3d64a3))
* **sidecar:** keep wrapper keys with installed JSX runtimes ([#239](https://github.com/mokly-ai/mokly/issues/239)) ([b0bd205](https://github.com/mokly-ai/mokly/commit/b0bd2057d3c1f3439beae939ec27572ad8570355))
* **sidecar:** load a folder's dotenv files in Storybook's own order ([ca54cda](https://github.com/mokly-ai/mokly/commit/ca54cda8efc3d8f4f2daf004d7bfb05e728abdfa))
* **sidecar:** load the entry file of a Storybook main folder ([#258](https://github.com/mokly-ai/mokly/issues/258)) ([11fb0eb](https://github.com/mokly-ai/mokly/commit/11fb0ebae49d9b5fa5e9aef40ce23de6cdc2c77a))
* **sidecar:** load TypeScript neighbors of synchronous PostCSS requires ([#194](https://github.com/mokly-ai/mokly/issues/194)) ([26d9d30](https://github.com/mokly-ai/mokly/commit/26d9d3012b241dccb44785e2796d1677909572d6))
* **sidecar:** match NaN refs, skip ignored getters, find encoded tokens ([#201](https://github.com/mokly-ai/mokly/issues/201)) ([f376217](https://github.com/mokly-ai/mokly/commit/f376217c6973aedf43bf5a73d98b11f9c3020fc1))
* **sidecar:** name the config file of a failed Vite setup ([#367](https://github.com/mokly-ai/mokly/issues/367)) ([72c8614](https://github.com/mokly-ai/mokly/commit/72c8614791712c5f362a0b56a8d4a6e00bc1284f))
* **sidecar:** name the failed file and every split in Vite messages ([#205](https://github.com/mokly-ai/mokly/issues/205)) ([0fbc2cd](https://github.com/mokly-ai/mokly/commit/0fbc2cd77744c25f02aca226518085ef40a59202))
* **sidecar:** reach every child process with a second interrupt ([#412](https://github.com/mokly-ai/mokly/issues/412)) ([01b4933](https://github.com/mokly-ai/mokly/commit/01b493364e39b1c35fab4b47072f54d0f6dd2897))
* **sidecar:** read a folder's Next.js project, ignore unrelated files ([#180](https://github.com/mokly-ai/mokly/issues/180)) ([1d675df](https://github.com/mokly-ai/mokly/commit/1d675df748ef91015eb0e0407d49d2816d3d64a3))
* **sidecar:** read base files of template imports from the base ([#420](https://github.com/mokly-ai/mokly/issues/420)) ([e471867](https://github.com/mokly-ai/mokly/commit/e4718677cac9c2c15b2484b9ee1c01f6c5f0ec61))
* **sidecar:** read the inline text of a stylesheet of any size ([82df084](https://github.com/mokly-ai/mokly/commit/82df0846755f3279ce03ba42e3920335850470df))
* **sidecar:** rebuild when a new file wins a package or public lookup ([#243](https://github.com/mokly-ai/mokly/issues/243)) ([a312b64](https://github.com/mokly-ai/mokly/commit/a312b641c819dcf4c97fdfc6ba958e55ade4ea99))
* **sidecar:** record a PostCSS read whose buffer offset is null ([#297](https://github.com/mokly-ai/mokly/issues/297)) ([383d099](https://github.com/mokly-ai/mokly/commit/383d099ced82d68cb42b5ac0418efa2a0c5c64bd))
* **sidecar:** record story uses with a key after a spread ([#218](https://github.com/mokly-ai/mokly/issues/218)) ([861bbeb](https://github.com/mokly-ai/mokly/commit/861bbeb82565e7557446cf8bce9c448c5c048c8d))
* **sidecar:** recover only the active export of an unbuilt package ([#235](https://github.com/mokly-ai/mokly/issues/235)) ([164a4bb](https://github.com/mokly-ai/mokly/commit/164a4bb9cb423632fc2cfc0fdf2a45e0963b77a0))
* **sidecar:** reject reuse evidence that a compile did not use ([#265](https://github.com/mokly-ai/mokly/issues/265)) ([b30bef2](https://github.com/mokly-ai/mokly/commit/b30bef204c82d76ae35ca309d3ff01bddf804445))
* **sidecar:** report the only Storybook folder to standalone CSS ([#283](https://github.com/mokly-ai/mokly/issues/283)) ([3c8fba6](https://github.com/mokly-ai/mokly/commit/3c8fba689e6bdcab6f290972bee0f7589b2ba3d2))
* **sidecar:** report Vite lookup directories as the lookup read them ([#264](https://github.com/mokly-ai/mokly/issues/264)) ([2ba7009](https://github.com/mokly-ai/mokly/commit/2ba7009ea12c9d8815c0847a47f082a51f3cb272))
* **sidecar:** reuse compiles that extend a package tsconfig ([#217](https://github.com/mokly-ai/mokly/issues/217)) ([a3753ec](https://github.com/mokly-ai/mokly/commit/a3753ecd1934813a4644ac32b451c458e4725efd))
* **sidecar:** run a beforeAll cleanup with the session of its hook ([#415](https://github.com/mokly-ai/mokly/issues/415)) ([fefcbc5](https://github.com/mokly-ai/mokly/commit/fefcbc5186441bfb09e871af71c52ada6c7bca18))
* **sidecar:** skip a setup file that links back to itself ([#341](https://github.com/mokly-ai/mokly/issues/341)) ([9cbc2f6](https://github.com/mokly-ai/mokly/commit/9cbc2f696374a4791327112a0d98dd0bd2cbd995))
* **sidecar:** skip looped manifests, and replace a setup whose base folder changes ([#331](https://github.com/mokly-ai/mokly/issues/331)) ([0a5c50f](https://github.com/mokly-ai/mokly/commit/0a5c50f73ab819bfe810ab9a561e8807ef82aabb))
* **sidecar:** take each bundle outcome from the reply ([#231](https://github.com/mokly-ai/mokly/issues/231)) ([232d439](https://github.com/mokly-ai/mokly/commit/232d439c724df83869b6cba076e933ad78aa5413))
* **sidecar:** take the evidence of a Vite setup at each read ([#212](https://github.com/mokly-ai/mokly/issues/212)) ([6897a86](https://github.com/mokly-ai/mokly/commit/6897a867a0916cd4b75a39b52b0dd0f65dd82cb9))
* **sidecar:** take the new text of a file that a Vite plugin hook transformed ([#315](https://github.com/mokly-ai/mokly/issues/315)) ([274793e](https://github.com/mokly-ai/mokly/commit/274793e7f49bacb86b612747a511a6b6ca202f73))
* **sidecar:** tell an author's getter error from a Mokly error ([#400](https://github.com/mokly-ai/mokly/issues/400)) ([30a39dc](https://github.com/mokly-ai/mokly/commit/30a39dcdda551abbf79835e2a7246a4b922448b6))
* **sidecar:** treat a null exports field as absent and see a linked index file ([#278](https://github.com/mokly-ai/mokly/issues/278)) ([d585888](https://github.com/mokly-ai/mokly/commit/d5858885665ff04ed106271fc3c2c3e59c709130))
* **static:** check linked package styles at their repository path ([#430](https://github.com/mokly-ai/mokly/issues/430)) ([30c332c](https://github.com/mokly-ai/mokly/commit/30c332c060ff5f95b371899cf943fc8891b3340c))
* **static:** check the output before a main file runs ([#369](https://github.com/mokly-ai/mokly/issues/369)) ([20dfe9b](https://github.com/mokly-ai/mokly/commit/20dfe9b86bd137a446e33c18fc7b2897d7311691))
* **static:** find Storybook mock calls whose module name + joins ([#269](https://github.com/mokly-ai/mokly/issues/269)) ([9c767ec](https://github.com/mokly-ai/mokly/commit/9c767eca98630ed58619b517b2ab0d2848bf8ed6))
* **static:** keep build scratch out of the output by construction ([#426](https://github.com/mokly-ai/mokly/issues/426)) ([57d71d6](https://github.com/mokly-ai/mokly/commit/57d71d64b3762e5ee9e04828d36fd5b9f70dc529))
* **static:** run the frame probe before the authored head ([#421](https://github.com/mokly-ai/mokly/issues/421)) ([ce2aad3](https://github.com/mokly-ai/mokly/commit/ce2aad34f0f2a0e8fbd9326bbf5ae7aa93b3c2b3))
* **storybook:** read main files, story ids, and mock calls as Storybook does ([#197](https://github.com/mokly-ai/mokly/issues/197)) ([0a8819e](https://github.com/mokly-ai/mokly/commit/0a8819ebccbcc6723d57b6aa4d3373f888264fc0))
* **ui:** fit the tag picker and a document in a small viewer ([#423](https://github.com/mokly-ai/mokly/issues/423)) ([425f4d3](https://github.com/mokly-ai/mokly/commit/425f4d3e5c3397099adf56df9046f7816a36a6e6))
* **ui:** follow the Layers row again after a scroll back to its place ([1c27653](https://github.com/mokly-ai/mokly/commit/1c27653da6b5cdbb7bdaba36bbd19b2ebce92e80))
* **ui:** free the page under labels, end hover with its Layers row ([#389](https://github.com/mokly-ai/mokly/issues/389)) ([fcd0ed8](https://github.com/mokly-ai/mokly/commit/fcd0ed89f2db677e9feb28ac60d9cf55a16b3ea9))
* **ui:** keep a reader's strip scroll when tabs leave ([1fb8ff5](https://github.com/mokly-ai/mokly/commit/1fb8ff561fec2e7614ea5d6a08181d94388a6e04))
* **ui:** keep the list role of each list without markers ([#228](https://github.com/mokly-ai/mokly/issues/228)) ([5ef6863](https://github.com/mokly-ai/mokly/commit/5ef6863c2f8855f58e75e04060304ae8f3883286))
* **ui:** keep the list role of the last lists without markers ([23e36c1](https://github.com/mokly-ai/mokly/commit/23e36c144edc7ea9b84d76cee96fc2ff4ce67ab1))
* **ui:** keep the panel's selected tab and its keys in view ([#240](https://github.com/mokly-ai/mokly/issues/240)) ([7308520](https://github.com/mokly-ai/mokly/commit/73085209a80ea3fb2ae2236902ea1907deab2a19))
* **ui:** report the row under the pointer again when the Layers rows change ([fcd0ed8](https://github.com/mokly-ai/mokly/commit/fcd0ed89f2db677e9feb28ac60d9cf55a16b3ea9))
* use a linked preview's own PostCSS module and dotenv files ([#190](https://github.com/mokly-ai/mokly/issues/190)) ([ca54cda](https://github.com/mokly-ai/mokly/commit/ca54cda8efc3d8f4f2daf004d7bfb05e728abdfa))
* **viewer:** check each component edit after a publication ([#391](https://github.com/mokly-ai/mokly/issues/391)) ([68c9c85](https://github.com/mokly-ai/mokly/commit/68c9c8579e3f7e891c55ecfd30e1aed95034da50))
* **viewer:** deliver the end of a pick after the viewer's work ([#397](https://github.com/mokly-ai/mokly/issues/397)) ([4eb5f93](https://github.com/mokly-ai/mokly/commit/4eb5f93edd3eaa3d4ef27f544f9c7e6399214297))
* **viewer:** end a highlight or an instance pick when one of its frames leaves ([#273](https://github.com/mokly-ai/mokly/issues/273)) ([7d52d00](https://github.com/mokly-ai/mokly/commit/7d52d0016584bf0cada58b5b0e2bba1b73964bf5))
* **viewer:** end a host pick at another owner through its claim ([#398](https://github.com/mokly-ai/mokly/issues/398)) ([0fc693c](https://github.com/mokly-ai/mokly/commit/0fc693cf4c2d1b91bf80351d9b6520f5796332b6))
* **viewer:** end a scroll whose frame fails its next list ([#407](https://github.com/mokly-ai/mokly/issues/407)) ([a69fd21](https://github.com/mokly-ai/mokly/commit/a69fd2140ff7581d6bc32832fe63ebd883f8bf9f))
* **viewer:** fail only the elements that pass a frame's box limit ([#382](https://github.com/mokly-ai/mokly/issues/382)) ([1612d9a](https://github.com/mokly-ai/mokly/commit/1612d9a111f29e13de508fb71d3656b8ae5493be))
* **viewer:** give picks and highlights one end at a replaced frame ([#319](https://github.com/mokly-ai/mokly/issues/319)) ([074693a](https://github.com/mokly-ai/mokly/commit/074693a4e30c9f9fab4571dc856772db8034313d))
* **viewer:** give the frame modes of inspection one owner ([#393](https://github.com/mokly-ai/mokly/issues/393)) ([296e181](https://github.com/mokly-ai/mokly/commit/296e181e197b3f80b7f6d6ce63d693fc5d1053dd))
* **viewer:** keep a dragged pointer and draw late highlight frames ([#211](https://github.com/mokly-ai/mokly/issues/211)) ([f20b9a5](https://github.com/mokly-ai/mokly/commit/f20b9a52a554b4e28ac7a933f58b5e7d938ddf4e))
* **viewer:** keep a dragged pointer beside a clipped frame edge ([2ff55a0](https://github.com/mokly-ai/mokly/commit/2ff55a0442a61b5802e12dea4ae1e51bf6847a2b))
* **viewer:** keep a gap cursor out of a diagonal frame ([#381](https://github.com/mokly-ai/mokly/issues/381)) ([86d1576](https://github.com/mokly-ai/mokly/commit/86d1576d80b1161497df5988d484fc780d582aca))
* **viewer:** keep a waiting highlight and a pick through unrelated work ([#327](https://github.com/mokly-ai/mokly/issues/327)) ([c646564](https://github.com/mokly-ai/mokly/commit/c646564db98a9163a8f75ed4b168636d346d17dc))
* **viewer:** keep browser keys working inside previews ([#249](https://github.com/mokly-ai/mokly/issues/249)) ([5c5a04a](https://github.com/mokly-ai/mokly/commit/5c5a04a35a853757d8dd3274e3df0b2afd8a884b))
* **viewer:** keep focus, Fit, the skip link and host links in place ([#254](https://github.com/mokly-ai/mokly/issues/254)) ([8267038](https://github.com/mokly-ai/mokly/commit/8267038e6d1d37d2a63e5fe9043e33a416f9b23b))
* **viewer:** keep the edits of a page while its file loads again ([#403](https://github.com/mokly-ai/mokly/issues/403)) ([b8d0354](https://github.com/mokly-ai/mokly/commit/b8d03548dc9504e3406518d9a9fe4d669944ecec))
* **viewer:** keep the host's page still when the catalogue scrolls ([#245](https://github.com/mokly-ai/mokly/issues/245)) ([409ab8e](https://github.com/mokly-ai/mokly/commit/409ab8ea54fc7a73e01f1b17dbdd4c3e4506ca7e))
* **viewer:** keep the host's stage view, so mutual Follow stands still ([#360](https://github.com/mokly-ai/mokly/issues/360)) ([22fc3ad](https://github.com/mokly-ai/mokly/commit/22fc3adc3c48305d2cfe3eacf00d93f10cbe4b9a))
* **viewer:** let an entry that the host opens at once win over a folder press ([409ab8e](https://github.com/mokly-ai/mokly/commit/409ab8ea54fc7a73e01f1b17dbdd4c3e4506ca7e))
* **viewer:** measure a hidden component frame when it first shows ([#222](https://github.com/mokly-ai/mokly/issues/222)) ([574f4f0](https://github.com/mokly-ai/mokly/commit/574f4f02d25353bf6e398f51656e80f76c5c638c))
* **viewer:** measure a new selection while an old read still waits ([#368](https://github.com/mokly-ai/mokly/issues/368)) ([33f0102](https://github.com/mokly-ai/mokly/commit/33f0102148a64fc103fd1020d73b28d3be930f88))
* **viewer:** read compared elements past form controls ([#268](https://github.com/mokly-ai/mokly/issues/268)) ([8a244bb](https://github.com/mokly-ai/mokly/commit/8a244bbd3442aa49566c36595c794dbfd3520bd6))
* **viewer:** read compared pages past named elements ([#288](https://github.com/mokly-ai/mokly/issues/288)) ([ad3f616](https://github.com/mokly-ai/mokly/commit/ad3f6168705929b54563fd868a133fc1a136b2f6))
* **viewer:** recover Props after a failed load and a new required prop ([#396](https://github.com/mokly-ai/mokly/issues/396)) ([6bd6e31](https://github.com/mokly-ai/mokly/commit/6bd6e31bb91d57ae3cc341499f2de5fbfda840b6))
* **viewer:** report each failed highlight measurement once ([#216](https://github.com/mokly-ai/mokly/issues/216)) ([2ff55a0](https://github.com/mokly-ai/mokly/commit/2ff55a0442a61b5802e12dea4ae1e51bf6847a2b))
* **viewer:** report each failure of an instance highlight once ([#256](https://github.com/mokly-ai/mokly/issues/256)) ([1be22d2](https://github.com/mokly-ai/mokly/commit/1be22d22a555aa32fdd00140fd52a289e88d5c05))
* **viewer:** report failures after a scheduler restart, a refused highlight and a failed pick ([#262](https://github.com/mokly-ai/mokly/issues/262)) ([10757fd](https://github.com/mokly-ai/mokly/commit/10757fdcb0c0e1d479ab66d0bbaaaa514f14af96))
* **viewer:** scroll to the selection when a hidden panel opens ([#227](https://github.com/mokly-ai/mokly/issues/227)) ([f50e111](https://github.com/mokly-ai/mokly/commit/f50e111ee848e9b9fba76773e8237315bde314c5))
* **viewer:** show a new entry in place of an older folder reveal ([409ab8e](https://github.com/mokly-ai/mokly/commit/409ab8ea54fc7a73e01f1b17dbdd4c3e4506ca7e))
* **viewer:** show an input for an unset prop that becomes required ([6bd6e31](https://github.com/mokly-ai/mokly/commit/6bd6e31bb91d57ae3cc341499f2de5fbfda840b6))
* **viewer:** show no error when a load ends a mount early ([#375](https://github.com/mokly-ai/mokly/issues/375)) ([4964fb5](https://github.com/mokly-ai/mokly/commit/4964fb5e51452b98fc5b09554fe045def9f391ec))
* **viewer:** show no page that a hidden frame loaded unseen ([#374](https://github.com/mokly-ai/mokly/issues/374)) ([819d646](https://github.com/mokly-ai/mokly/commit/819d646ae23eeaeb45ac063fb6755aa1c3fe7716))
* **viewer:** show the current row when the phone catalogue opens ([#237](https://github.com/mokly-ai/mokly/issues/237)) ([1c27653](https://github.com/mokly-ai/mokly/commit/1c27653da6b5cdbb7bdaba36bbd19b2ebce92e80))
* **viewer:** start an element pick on the frames that can take it ([#383](https://github.com/mokly-ai/mokly/issues/383)) ([b998724](https://github.com/mokly-ai/mokly/commit/b9987240ae40684656d45a369ede10d620706f53))
* **viewer:** tell a host when the reader returns to the tab it holds ([#244](https://github.com/mokly-ai/mokly/issues/244)) ([1fb8ff5](https://github.com/mokly-ai/mokly/commit/1fb8ff561fec2e7614ea5d6a08181d94388a6e04))
* **viewer:** wrap long names in Inspect, pan after a label read ([#323](https://github.com/mokly-ai/mokly/issues/323)) ([34f8197](https://github.com/mokly-ai/mokly/commit/34f81977c1906a906a1b6291f757eb46b46cbaef))
* **vite:** skip a looped tsconfig.json when a Vite setup loads ([#335](https://github.com/mokly-ai/mokly/issues/335)) ([ac03cc4](https://github.com/mokly-ai/mokly/commit/ac03cc4504adf4a56b9c4b93d3172acdd09b4336))
* **vite:** start a new process for edits that Vite keeps in memory ([#334](https://github.com/mokly-ai/mokly/issues/334)) ([b6db899](https://github.com/mokly-ai/mokly/commit/b6db8999b10b66df9eb545f23c5627123ececf22))
* **watch:** keep only admitted folders under watch while Serve attaches ([#301](https://github.com/mokly-ai/mokly/issues/301)) ([c74a50c](https://github.com/mokly-ai/mokly/commit/c74a50ca2dbb7dbdfe24b24ef41f403623466d42))
* **watch:** leave out the reservation folders of nested outputs ([ad3f301](https://github.com/mokly-ai/mokly/commit/ad3f301f418cf2fcab032e4a3f61132677ef9f8b))
* **watch:** see a folder that appears while Serve attaches its watches ([#291](https://github.com/mokly-ai/mokly/issues/291)) ([3d61625](https://github.com/mokly-ai/mokly/commit/3d61625f91092d654f4a5d0f60e6c5181de6f770))
* **watch:** see a new file of a template import in a folder without a bundled file ([#429](https://github.com/mokly-ai/mokly/issues/429)) ([f2a9452](https://github.com/mokly-ai/mokly/commit/f2a9452e71caf538717b9fe906113c2b16a7bbea))
* **watch:** start Serve on macOS in projects with many folders ([#314](https://github.com/mokly-ai/mokly/issues/314)) ([191af61](https://github.com/mokly-ai/mokly/commit/191af610459e33728a2dcb514b1f9c65cc94fa34))


### Performance Improvements

* **frame:** make the first click on a large page about twice as fast ([#242](https://github.com/mokly-ai/mokly/issues/242)) ([604792b](https://github.com/mokly-ai/mokly/commit/604792b2ac74c0b4a07c97c4bb709c52133a3d33))
* **viewer:** measure a frame once for all outlines of other readers ([#252](https://github.com/mokly-ai/mokly/issues/252)) ([d079d8f](https://github.com/mokly-ai/mokly/commit/d079d8fc8606da38c623f822895442b0ed308a55))

## [0.34.0](https://github.com/mokly-ai/mokly/compare/v0.33.0...v0.34.0) (2026-12-24)


### ⚠ BREAKING CHANGES

* **viewer:** the frame probe speaks wire version 10, whose canvas-key event carries the keydown fields. @mokly/ui/canvas-stage no longer exports canvasKeyCommand or CanvasKeyEvent, and CanvasStageHandle requires zoomToBox, holdHand and releaseHand. The upgrade guide has the steps.
* **viewer:** LayersTree of @mokly/ui takes count in place of frame, LayersTreeHead gives usage as waiting or unavailable, LayersUsageLine is removed, and a selected frame of InspectSelection gives its entry and its frame label. The upgrade guide has the steps.

### Features

* **app:** discuss screens in a Comments tab of the viewer ([#116](https://github.com/mokly-ai/mokly/issues/116)) ([314cca5](https://github.com/mokly-ai/mokly/commit/314cca5133c4572047ff30f65c58615484bb5765))
* **app:** draw History as an icon with a key tooltip ([#171](https://github.com/mokly-ai/mokly/issues/171)) ([43934bf](https://github.com/mokly-ai/mokly/commit/43934bff5bacee23c18ec02eb134d8df83c08408))
* **app:** keep the project list current in the background ([#157](https://github.com/mokly-ai/mokly/issues/157)) ([e730447](https://github.com/mokly-ai/mokly/commit/e730447ba380f47e8a96260e06084c3416255c60))
* **app:** name the branch and the screen in the viewer's path ([#129](https://github.com/mokly-ai/mokly/issues/129)) ([297c0f4](https://github.com/mokly-ai/mokly/commit/297c0f4aaa13d39e74e66b55a606dfb3470450cc))
* **app:** send feedback from the command palette ([#118](https://github.com/mokly-ai/mokly/issues/118)) ([64f8133](https://github.com/mokly-ai/mokly/commit/64f8133bb7d83feef83c0c2d702ca90cfdaa7f79))
* **app:** show the branch's cloud machine in the viewer's bar ([#142](https://github.com/mokly-ai/mokly/issues/142)) ([62559e9](https://github.com/mokly-ai/mokly/commit/62559e94f25761400f24efb7b7ed91b6c2053855))
* **cloud:** show the operator notice and the two off states ([#106](https://github.com/mokly-ai/mokly/issues/106)) ([1ea9871](https://github.com/mokly-ai/mokly/commit/1ea9871970ae362ae02a827bc2e61e3db8c5a8a0))
* **connect:** take app notes inside a message command ([#154](https://github.com/mokly-ai/mokly/issues/154)) ([cc38c4d](https://github.com/mokly-ai/mokly/commit/cc38c4dc35b0f9ca8177ef4c757ecdd1a95029af))
* **palette:** give the light theme the neutral greys of the dark theme ([#164](https://github.com/mokly-ai/mokly/issues/164)) ([a1a8fb1](https://github.com/mokly-ai/mokly/commit/a1a8fb1c6071d0aeaface021ba7c8cceaf3c2d06))
* **site:** add the gallery of public projects ([#152](https://github.com/mokly-ai/mokly/issues/152)) ([3e335c0](https://github.com/mokly-ai/mokly/commit/3e335c02624fae66a57c9995d8e05921f0a6c76a))
* **ui:** draw Collapse all as an icon ([#160](https://github.com/mokly-ai/mokly/issues/160)) ([4c4d28c](https://github.com/mokly-ai/mokly/commit/4c4d28cb62a21b85d16feafc2225f1a857e4d144))
* **viewer:** keyboard shortcuts for the Browse shell ([#69](https://github.com/mokly-ai/mokly/issues/69)) ([5629379](https://github.com/mokly-ai/mokly/commit/56293791ad137053ed8f63c85cb75b851ad0ea26))
* **viewer:** list visible frames in Layers and edit props in place ([#115](https://github.com/mokly-ai/mokly/issues/115)) ([b398e46](https://github.com/mokly-ai/mokly/commit/b398e469820d10126d1b73c057272b5c94ca1920))


### Bug Fixes

* **app:** close the bar's open menu on a press in a preview ([62559e9](https://github.com/mokly-ai/mokly/commit/62559e94f25761400f24efb7b7ed91b6c2053855))
* **app:** keep the steps of a live screens start in order ([62559e9](https://github.com/mokly-ai/mokly/commit/62559e94f25761400f24efb7b7ed91b6c2053855))
* **cli:** hide secrets across the cause separator and skipped text ([#146](https://github.com/mokly-ai/mokly/issues/146)) ([e039cb2](https://github.com/mokly-ai/mokly/commit/e039cb2aa01462218dd7ad1b1dd4c91f8244a983))
* **cli:** hide secrets across the words that join two failures ([#161](https://github.com/mokly-ai/mokly/issues/161)) ([c3db480](https://github.com/mokly-ai/mokly/commit/c3db480f8d5563c7be5a9b8717c0cc9eb270ec89))
* **cli:** protect connect secrets and keep scratch out of the checkout ([#138](https://github.com/mokly-ai/mokly/issues/138)) ([8af444e](https://github.com/mokly-ai/mokly/commit/8af444ec8af922e2382b516f4b338f88ca4c01a6))
* close three gaps in source protection and CSS package imports ([#139](https://github.com/mokly-ai/mokly/issues/139)) ([9bcd5a1](https://github.com/mokly-ai/mokly/commit/9bcd5a16079a2d21e1aca844200b1a601a0eafa6))
* **compare:** match changed CSS in the documents that frames show ([#137](https://github.com/mokly-ai/mokly/issues/137)) ([02a9cca](https://github.com/mokly-ai/mokly/commit/02a9cca47dba239956691552fed272e570e6cabb))
* **compare:** read validation identities outside the input lock ([00b5315](https://github.com/mokly-ai/mokly/commit/00b5315d49daed79e49c4358a42fa834c6ac8765))
* **compare:** read validation identities with no arena lock held ([#163](https://github.com/mokly-ai/mokly/issues/163)) ([2db3552](https://github.com/mokly-ai/mokly/commit/2db3552c2eb5198c75ad75fb29b0383a03787eb3))
* **compare:** warn for configured files that Git ignores ([407515a](https://github.com/mokly-ai/mokly/commit/407515a51bcf466296938be0a7187126095e553d))
* **css:** give PostCSS plugins the workspace source of an import ([9bcd5a1](https://github.com/mokly-ai/mokly/commit/9bcd5a16079a2d21e1aca844200b1a601a0eafa6))
* **css:** keep the authored import name for a path that plugins misread ([9bcd5a1](https://github.com/mokly-ai/mokly/commit/9bcd5a16079a2d21e1aca844200b1a601a0eafa6))
* **deps:** remove the stale plist audit exception ([#132](https://github.com/mokly-ai/mokly/issues/132)) ([e4049e9](https://github.com/mokly-ai/mokly/commit/e4049e938cca0be6abcb0499d3c540f940240905))
* keep static Vite imports first and read identities unlocked ([#135](https://github.com/mokly-ai/mokly/issues/135)) ([00b5315](https://github.com/mokly-ai/mokly/commit/00b5315d49daed79e49c4358a42fa834c6ac8765))
* **platform:** confirm each guard kill on macOS ([#122](https://github.com/mokly-ai/mokly/issues/122)) ([e1ca1e1](https://github.com/mokly-ai/mokly/commit/e1ca1e18871d3d9694cbb2c7cba4e96c8ba7ef9f))
* read any process name and ignore a relative TMPDIR ([#167](https://github.com/mokly-ai/mokly/issues/167)) ([2d9475c](https://github.com/mokly-ai/mokly/commit/2d9475cac5a348fb38cfe24ff461718fe2ffdf8a))
* **server:** try the next port when Windows refuses one ([#119](https://github.com/mokly-ai/mokly/issues/119)) ([68f1843](https://github.com/mokly-ai/mokly/commit/68f18434b8dc801cd9919c2a956b332ad07c6c3a))
* **sidecar:** give stylesheet imports the right value and CSS ([#170](https://github.com/mokly-ai/mokly/issues/170)) ([d23dcf7](https://github.com/mokly-ai/mokly/commit/d23dcf74b0a0d9e3dce92222091bd7f91b098161))
* **sidecar:** keep relative PostCSS requires local, list special files ([#136](https://github.com/mokly-ai/mokly/issues/136)) ([40856cd](https://github.com/mokly-ai/mokly/commit/40856cdba516bc859a7a5ac5fa7ba454ab14ca46))
* **sidecar:** list special files in the reuse checks of a compilation ([40856cd](https://github.com/mokly-ai/mokly/commit/40856cdba516bc859a7a5ac5fa7ba454ab14ca46))
* **sidecar:** read repeated keys and empty paths as esbuild does ([#162](https://github.com/mokly-ai/mokly/issues/162)) ([b51396b](https://github.com/mokly-ai/mokly/commit/b51396bcd1c33a465a92f5413e8745933ad8a898))
* **sidecar:** read repeated tsconfig keys as esbuild does ([#141](https://github.com/mokly-ai/mokly/issues/141)) ([e6ad96e](https://github.com/mokly-ai/mokly/commit/e6ad96eeebc4a1e1d9e94fa7fe6ccd31ff114d9c))
* **sidecar:** resolve Vite imports and base env files from current inputs ([#155](https://github.com/mokly-ai/mokly/issues/155)) ([5058953](https://github.com/mokly-ai/mokly/commit/505895384ceb5d55c290ad014dffd91fa2fe3652))
* start the sidecar with V8 options and warn for ignored config files ([#140](https://github.com/mokly-ai/mokly/issues/140)) ([407515a](https://github.com/mokly-ai/mokly/commit/407515a51bcf466296938be0a7187126095e553d))
* **ui:** keep the panel tabs in place while a tab is hovered ([#156](https://github.com/mokly-ai/mokly/issues/156)) ([5b1bccf](https://github.com/mokly-ai/mokly/commit/5b1bccf9f6716069d69bb7bdc052bec8f7a43170))
* **viewer:** end a catalogue read without its body cancel ([#148](https://github.com/mokly-ai/mokly/issues/148)) ([207019e](https://github.com/mokly-ai/mokly/commit/207019e14fa1104a726f33510bc4ba1091e05d98))
* **viewer:** end a lost element highlight while another call is pending ([064db52](https://github.com/mokly-ai/mokly/commit/064db52cebaaebb7605eaa182130c3c592e0713f))
* **viewer:** fix four defects of highlights, hover tags, and markers ([#150](https://github.com/mokly-ai/mokly/issues/150)) ([064db52](https://github.com/mokly-ai/mokly/commit/064db52cebaaebb7605eaa182130c3c592e0713f))
* **viewer:** fix untouched props, retry focus, and evidence cards ([#147](https://github.com/mokly-ai/mokly/issues/147)) ([c1b92a9](https://github.com/mokly-ai/mokly/commit/c1b92a91af6ca3c6ac6b6c5beeef8b1cfa023bab))
* **viewer:** keep an element highlight through a failed measurement ([064db52](https://github.com/mokly-ai/mokly/commit/064db52cebaaebb7605eaa182130c3c592e0713f))
* **viewer:** make element markers unavailable when a list fails ([064db52](https://github.com/mokly-ai/mokly/commit/064db52cebaaebb7605eaa182130c3c592e0713f))
* **viewer:** read saved and kept props by own name ([#173](https://github.com/mokly-ai/mokly/issues/173)) ([cdfb0a8](https://github.com/mokly-ai/mokly/commit/cdfb0a83e0d8e54bb4d455d46ea81ba0201f4069))
* **viewer:** remove comparison details from the Browse tab ([#123](https://github.com/mokly-ai/mokly/issues/123)) ([71b2de6](https://github.com/mokly-ai/mokly/commit/71b2de67ca5311bee628abdb62263d01d41fc7e0))
* **viewer:** remove the green tint from the dark preview background ([#158](https://github.com/mokly-ai/mokly/issues/158)) ([fead479](https://github.com/mokly-ai/mokly/commit/fead4790f4375d000688c46c2dae6126dfb08322))
* **viewer:** show true values for a prop named like toString ([#166](https://github.com/mokly-ai/mokly/issues/166)) ([cffbc45](https://github.com/mokly-ai/mokly/commit/cffbc45164d75d30a317217e0c2dfb4a2dfcc734))

## [0.33.0](https://github.com/mokly-ai/mokly/compare/v0.32.0...v0.33.0) (2026-12-23)


### ⚠ BREAKING CHANGES

* Delete relatedDocs from each entry and each screen variant. Mokly writes entry detail version 6, and the viewer reads only that version. Upgrade the CLI and @mokly/viewer together, and publish each catalogue again from a new commit. Import EntryDetailV6 in place of EntryDetailV5, and remove relatedDocs from DetailMetadata, EntryMetadata, EntryRecord, ManifestComponent and ManifestComponentVariant values. The upgrade guide gives the steps.
* **viewer:** the TopBar of @mokly/ui takes no search. Pass the search record to CatalogueNavigation instead.
* **viewer:** move Used by to Browse and take Props out of Inspect ([#104](https://github.com/mokly-ai/mokly/issues/104))

### Features

* **agents:** attach files to messages to the agent ([#70](https://github.com/mokly-ai/mokly/issues/70)) ([21e32a0](https://github.com/mokly-ai/mokly/commit/21e32a00c0645f4b60f06bb8ec6c08429a887959))
* **app:** show Working in the agent chat while the sandbox starts ([#80](https://github.com/mokly-ai/mokly/issues/80)) ([4ba5cbe](https://github.com/mokly-ai/mokly/commit/4ba5cbe814a9e49e04776844518b3c553726b7fe))
* remove related docs from entries and Details ([#99](https://github.com/mokly-ai/mokly/issues/99)) ([5656fc3](https://github.com/mokly-ai/mokly/commit/5656fc30f84189bed0383966fa420f35c3a33905))
* **viewer:** drop three repeated rows from the Browse tab ([#100](https://github.com/mokly-ai/mokly/issues/100)) ([e8840ca](https://github.com/mokly-ai/mokly/commit/e8840ca46b127afbb8a0d71d2df01710d42f7c06))
* **viewer:** hold Markdown documents fixed and scroll them with the wheel ([#98](https://github.com/mokly-ai/mokly/issues/98)) ([99747db](https://github.com/mokly-ai/mokly/commit/99747db9398f425a041d5a67e9cb1825ea991de8))
* **viewer:** move the search from the top bar into the catalogue ([#101](https://github.com/mokly-ai/mokly/issues/101)) ([3114b1e](https://github.com/mokly-ai/mokly/commit/3114b1e265bef179a7f12847b29cd6021cdeb818))
* **viewer:** move Used by to Browse and take Props out of Inspect ([#104](https://github.com/mokly-ai/mokly/issues/104)) ([e69d766](https://github.com/mokly-ai/mokly/commit/e69d766dffdabedd8d90bdae9816bca78c78074a))
* **viewer:** report why a marker is unavailable ([#95](https://github.com/mokly-ai/mokly/issues/95)) ([dbfdf1e](https://github.com/mokly-ai/mokly/commit/dbfdf1eb7c5d72de7f8a01072940562f711d259d))


### Bug Fixes

* **ci:** test token readers in the design attribution matrix ([#102](https://github.com/mokly-ai/mokly/issues/102)) ([d1fb84c](https://github.com/mokly-ai/mokly/commit/d1fb84cd2165c14bb747cc26015383701ef0a240))
* **deps:** review the domutils advisories that block the releases ([#108](https://github.com/mokly-ai/mokly/issues/108)) ([7954191](https://github.com/mokly-ai/mokly/commit/7954191067f182d710fc98be6de8e93e9b047e46))
* **ui:** keep trackpad swipes on the canvas after it moves a frame under the pointer ([#110](https://github.com/mokly-ai/mokly/issues/110)) ([137cb2c](https://github.com/mokly-ai/mokly/commit/137cb2c06f59594d9c0b865d012cd0d4ff666d56))
* **viewer:** read stored targets once and keep the markers of current frames ([#90](https://github.com/mokly-ai/mokly/issues/90)) ([b201cf2](https://github.com/mokly-ai/mokly/commit/b201cf24fb6772cdb6a2f0410abc46760332744d))

## [0.32.0](https://github.com/mokly-ai/mokly/compare/v0.31.0...v0.32.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **viewer:** `ElementRef` of `@mokly/viewer` has no `position`. Remove each read of the field, and remove it from each `ElementRef` that you write. The viewer ignores the `position` of a stored reference and matches the reference by the rules of this release. A guess scores only the element's details and its path, so among equal siblings an element whose own text changed can be `unavailable` where 0.31.0 gave a guess.

### Features

* **viewer:** add the command palette to the hosted viewer ([#66](https://github.com/mokly-ai/mokly/issues/66)) ([b0e7e0e](https://github.com/mokly-ai/mokly/commit/b0e7e0e3f81ffa0ba8de222b72f75ec0af303607))
* **viewer:** describe an element without its position ([#47](https://github.com/mokly-ai/mokly/issues/47)) ([98eea6f](https://github.com/mokly-ai/mokly/commit/98eea6f002f8e41c9ee9af0498ef2648c3e48c4d))


### Bug Fixes

* **frame:** report canvas wheel, pinch and scroll in every animation frame ([#81](https://github.com/mokly-ai/mokly/issues/81)) ([60a00c2](https://github.com/mokly-ai/mokly/commit/60a00c279054f1afabb42ddfc9054ddc5005e7c6))
* **link:** complete the close handshake on the host ([#78](https://github.com/mokly-ai/mokly/issues/78)) ([c745255](https://github.com/mokly-ai/mokly/commit/c74525540badc4a6acc8ab36a270a50bb3618e2c))
* **viewer:** open each cross-origin frame at the address of its mount ([#79](https://github.com/mokly-ai/mokly/issues/79)) ([af306fe](https://github.com/mokly-ai/mokly/commit/af306fe2a9147fa5a53acf47d2e4af99eb9726b8))

## [0.31.0](https://github.com/mokly-ai/mokly/compare/v0.30.0...v0.31.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* the build failure cause list of the API no longer holds `unsupported-lockfile`.
* **css:** a token-only change in a global rule no longer lists every view in Changes. The new protocol page docs/protocol/mokly-css-token-tracing.md gives the rules and the conservative cases.
* **viewer:** `ViewerHostTab.width` is removed. A host tab keeps the right panel's shared width. `EmbeddedLayout` no longer takes `panelWidth`.

### Features

* **agent:** draw the agent's reply as Markdown ([#71](https://github.com/mokly-ai/mokly/issues/71)) ([d392457](https://github.com/mokly-ai/mokly/commit/d392457767e78d0794b3ae7b2f09002cde007b6a))
* **app:** add a static Pages build of the web app export ([#33](https://github.com/mokly-ai/mokly/issues/33)) ([7e912ea](https://github.com/mokly-ai/mokly/commit/7e912eabcfd5b087171d8e8e91d5383eda0b1346))
* **cli:** ship the Mokly agent skills and `mokly skills install` ([#54](https://github.com/mokly-ai/mokly/issues/54)) ([ed2dc3e](https://github.com/mokly-ai/mokly/commit/ed2dc3e6d108d5fa8c5d93247595836ad67cc75b))
* **cloud:** show live view sandboxes in place of the empty stage, and link references, not publications ([#67](https://github.com/mokly-ai/mokly/issues/67)) ([bebd8b0](https://github.com/mokly-ai/mokly/commit/bebd8b06a856779033baf705b1d0e8b14401b842))
* **css:** trace changed tokens to the rules that read them ([#37](https://github.com/mokly-ai/mokly/issues/37)) ([8b06dd4](https://github.com/mokly-ai/mokly/commit/8b06dd433405538990cd745eb5f98c4d68a26849))
* **install-roots:** share the install folders of a config with Mokly Cloud ([#68](https://github.com/mokly-ai/mokly/issues/68)) ([189d3ed](https://github.com/mokly-ai/mokly/commit/189d3ed72d26cc537f911d332301a8218b78706c))
* keep Mokly's words fixed inside library messages (item 580 A) ([#44](https://github.com/mokly-ai/mokly/issues/44)) ([aeea350](https://github.com/mokly-ai/mokly/commit/aeea35099f52462322674728929aa57c86c893b7))
* support Bun repositories in base installs and cloud builds ([#53](https://github.com/mokly-ai/mokly/issues/53)) ([5daaade](https://github.com/mokly-ai/mokly/commit/5daaadec318c4f8064402bab3b55448cfc755a49))
* **ui:** fold a long entry description to three lines ([#21](https://github.com/mokly-ai/mokly/issues/21)) ([7bb0844](https://github.com/mokly-ai/mokly/commit/7bb0844ea7b3568360151873cdb013d98dce4ff6))
* **ui:** let the Layers tree take its whole share, one half at first ([#30](https://github.com/mokly-ai/mokly/issues/30)) ([7602fb0](https://github.com/mokly-ai/mokly/commit/7602fb0cd9cc38ac65cd44013717525eb15ede96))
* **ui:** put the branch line's commits on the start branch's row ([#16](https://github.com/mokly-ai/mokly/issues/16)) ([f5629d2](https://github.com/mokly-ai/mokly/commit/f5629d295904b655528ba33857c64acc26050f4f))
* **viewer:** open only the sections when the catalogue first loads ([#52](https://github.com/mokly-ai/mokly/issues/52)) ([cc94eaf](https://github.com/mokly-ai/mokly/commit/cc94eaff53fb198f4379f4a77252f9d592078331))
* **viewer:** share one right panel width and separator across all tabs ([#14](https://github.com/mokly-ai/mokly/issues/14)) ([7b85bdd](https://github.com/mokly-ai/mokly/commit/7b85bddf49910de96972a420cb2c668789e73147))


### Bug Fixes

* **ci:** list Cloudflare Pages deployments 25 at a time ([#9](https://github.com/mokly-ai/mokly/issues/9)) ([cad0825](https://github.com/mokly-ai/mokly/commit/cad082504b0e07310741148a7f6c76066729ff6f))
* **deps:** follow the advisory database changes for glob, parse5, and plist ([#72](https://github.com/mokly-ai/mokly/issues/72)) ([2584dfc](https://github.com/mokly-ai/mokly/commit/2584dfc6f39d06678802ed2c661b3181a0f66b08))
* **deps:** patch the semver and Vite floor advisories ([#39](https://github.com/mokly-ai/mokly/issues/39)) ([020c0ed](https://github.com/mokly-ai/mokly/commit/020c0ed4ac8be7d0d261d50c48eb8954a4770d87))
* give the redactor quoted values and tag text raw ([#48](https://github.com/mokly-ai/mokly/issues/48)) ([70afc08](https://github.com/mokly-ai/mokly/commit/70afc08b794b4bbb3d59602073bc304b342e3c29))
* hide secrets across cause line breaks and Git error tags ([#49](https://github.com/mokly-ai/mokly/issues/49)) ([8be391e](https://github.com/mokly-ai/mokly/commit/8be391e1f3a9e9e7ec776bd3d2bdb77656323bf1))
* match each secret before an escaped value prints ([#46](https://github.com/mokly-ai/mokly/issues/46)) ([0dde499](https://github.com/mokly-ai/mokly/commit/0dde4997b27ec3113dd74dd083a06d176d4d9a9a))
* **ui:** align Inspect metadata labels to the top of their values ([#22](https://github.com/mokly-ai/mokly/issues/22)) ([bf107c7](https://github.com/mokly-ai/mokly/commit/bf107c7c4c243d462026b3a19dd281ac0616a612))
* **viewer:** keep the Browse selection on a click under Changes ([#63](https://github.com/mokly-ai/mokly/issues/63)) ([6d12f27](https://github.com/mokly-ai/mokly/commit/6d12f27b7362b4fa9da4b3dde3a628dc624a0c5b))
* **viewer:** stop rendering the whole workspace on each canvas pan ([#60](https://github.com/mokly-ai/mokly/issues/60)) ([770f9bb](https://github.com/mokly-ai/mokly/commit/770f9bb0e03da5cb8f8bad1265c2e9833deda828))

## [0.30.0](https://github.com/mokly-ai/mokly/compare/v0.29.0...v0.30.0) (2026-12-15)


### Continuous Integration

* remove the Cloud CI wait from the public Required CI ([#4](https://github.com/mokly-ai/mokly/issues/4)) ([a8cd797](https://github.com/mokly-ai/mokly/commit/a8cd797f0a58c378eb12130094ccefb86d9d072f))

## 0.29.0 (2026-12-12)


### ⚠ BREAKING CHANGES

* **agents:** code that covers every host slot name, or that implements the viewer handle itself, needs a change before it compiles.
    - `HostSlotName` of `@mokly/ui/embedded-layout` names two new host
      slots. Handle the new values `"hostTab"` and `"statusEnd"` in each
      `switch` or `Record` that covers every slot.
    - `MoklyViewerHandle` of `@mokly/viewer` has a new method. Add
      `showPanel()` to each object that you write as a `MoklyViewerHandle`,
      such as a test double or a proxy.

### Features

* **agents:** add the agents panel with every agent switch off ([#855](https://github.com/mokly-ai/mokly-cloud/issues/855)) ([51f6b6d](https://github.com/mokly-ai/mokly-cloud/commit/51f6b6d9bcbbec754efdf65da153ef833d01ba99))
* **cloud:** detect the config path of the chosen repository ([#839](https://github.com/mokly-ai/mokly-cloud/issues/839)) ([8f9b729](https://github.com/mokly-ai/mokly-cloud/commit/8f9b729579bb4c2f8a350242019968f06db397a6))
* **cloud:** turn on the metered overage writes in main-preview ([#857](https://github.com/mokly-ai/mokly-cloud/issues/857)) ([a8474de](https://github.com/mokly-ai/mokly-cloud/commit/a8474de77febedee5e524bb2b8610c3a6755e626))
* **cloud:** turn on the metered overage writes in production ([#858](https://github.com/mokly-ai/mokly-cloud/issues/858)) ([2bf9489](https://github.com/mokly-ai/mokly-cloud/commit/2bf948983247d3bbbd8154782ab40f3902ce2e5b))


### Bug Fixes

* **viewer:** hold a loading canvas frame so a pinch zooms the canvas ([#826](https://github.com/mokly-ai/mokly-cloud/issues/826)) ([e7888fb](https://github.com/mokly-ai/mokly-cloud/commit/e7888fb0b3d9618245c789b7a33c49ba134ffde1))

## 0.28.0 (2026-12-10)


### ⚠ BREAKING CHANGES

* **frame:** the frame probe wire version moves from 5 to 6. A custom frame adapter that sends wire messages must use version 6. `FrameEvent` has the new `external-link` member.
* one mockup catalogue with a cloud part and a design part ([#791](https://github.com/mokly-ai/mokly-cloud/issues/791))
* catalogue index 11 and entry detail 5 change the published formats and packages:
    - The CLI writes catalogue index version 11 and entry detail version
      5, and the viewer reads only these versions. Republish a catalogue
      that an earlier release built to open it in this viewer. Update a
      receiver that checks the index version before you upload. Mokly
      Cloud accepts only uploads of index 11, so it refuses an upload from
      an earlier CLI with HTTP 426 `upload-unsupported-version`.
    - A current family, a parent entry and its variants, has one detail
      file at `mokly-viewer/entries/{parent path}.json`. The index record
      of a current variant has no `detailId`. A removed entry keeps its
      own file in its comparison generation.
    - Index records no longer carry `propSchema`, `props`, `controls`,
      `details.description`, `details.rationale`, or
      `details.relatedDocs`. Read them from the detail file of the entry.
      Views and pages no longer carry `documentKey`, and documents no
      longer carry `documentKeys`.
    - A folder node of `tree` has no `order`, and the index has no
      top-level `treeOrder`. `tree` gives the folders in their authored
      order.
    - `EntryDetailV5` replaces `EntryDetailV4`. It describes a family
      file, `FamilyDetailFile`, or a historical file,
      `HistoricalDetailFile`. `EntryDetail` is one decoded entry, and
      `decodeEntryDetail` of `@mokly/viewer` expands a file into its
      entries.
    - The viewer calls the `detail` source with the path of the family
      parent, or with the path and the `snapshotId` of a removed entry.
    - `UsageRow` replaces `UsageLink`. `usedBy` and `affected` hold one
      row for each consumer group.
    - The records of a detail file name an instance, a slot, or a range
      by its position in its table, and they hold no `key`, `propsKey`,
      `order`, or `source`. Each table has its own position type in
      `@mokly/model`, so a plain number or a position of another table no
      longer compiles as a position. `decodeEntryDetail` throws for a
      position that names no record and for records that name each other
      in a cycle, and the viewer shows that entry as unavailable.
    - `CatalogueScreen`, `CatalogueComponent`, and `CatalogueRecord` name
      only current records, and the `entry` of a `RemovedEntry` is a
      `RemovedCatalogueRecord`. The parent and variant types exclude each
      other. A record with both `detailId` and `variantOf`, a record
      passed on as a parent or a variant after an `in` check, and a
      removed record passed as a current record no longer compile. The
      upgrade guide gives each replacement.
    - `CatalogueComponentVariant` of `@mokly/viewer` is the generated
      type, and the viewer type `CatalogueEntry` has no `detailId`.
    - A family file must fit in 64 MiB. `mokly build` and `mokly publish`
      fail with `export-invalid` above it, and the upload and the receiver
      apply the same limit to each file. `build`, `publish`, and `serve`
      give the `detail-size` warning above 32 MiB.
    - A ready `comparison` has `eligible: true` only when a reader can
      select the comparison, so the Mobile view of a component is never
      eligible. With Changes enabled, a build in which no row compares and
      no entry is removed writes no file into the comparison generation.
    - A static host on another origin than its application sends the
      correct `Content-Type`, `Access-Control-Allow-Origin` with the exact
      application origin, `Vary: Origin`, and `X-Content-Type-Options:
      nosniff` on every response of the catalogue origin, not on a list of
      paths.
* element inspection changes the published packages:
    - The frame probe accepts only wire version 6, so an adapter of version
      5 or earlier, such as the one of an earlier desktop app or of an
      earlier `@mokly/viewer`, cannot mount pages of this release.
      `postMessageAdapter` still opens version 5 and 4 pages.
    - Version 6 sends a `boundaries` list that passes the message cap in
      parts with `more: true`, and a custom adapter joins them.
    - The `click` event of `FrameEvent` has `key: string | null`.
    - A `sameOriginAdapter` mount ends at a later load of a document that
      it does not accept, and later calls reject with `disposed`.
    - `CanvasView` of `@mokly/ui/canvas-stage` has `placedBy` in place of
      `fitted`.
    - `PanelTab` of `@mokly/ui/panel-tabs` adds `"browse"`.
    - The subpath `@mokly/ui/instance-tree` is removed, with
      `InstanceTree`, `InstanceNode`, `InstanceViewport`, and
      `InstanceTreeUsage`.
    - Another inspection owner, such as a host highlight or Highlight
      components, ends an active pick of either target once with
      `cancelled`, and a pending `startPick` rejects with `disposed`.
    - `PickEnd` adds the member `reason: "selected"` with `element`.
    - `ViewerMarker` is a union of an instance marker and an element
      marker.
    - In the Browse tab, which a mount opens, a host instance highlight
      only draws: hover and click report any instance, and the page's
      links follow.
    - The build of `@mokly/mokly` fails with `invalid-source-path` for each
      file that a root matches whose repository path holds a backslash or
      a colon, also a file that a folder record excludes, and for each
      module with such a path that calls a definition function such as
      `defineScreen`, also outside the roots. A base commit with such a
      file shows Changes as unavailable.
    - `build` and Serve write an element map for each current screen and
      component view at `mokly-viewer/elements/{documentKey}.json`. A host
      on another origin than its viewer sends the CORS headers of
      `mokly-viewer/entries/**` on these files too.
    - On Linux and macOS, a backslash in the path of the configuration
      file from the Git root no longer becomes a slash, so
      `mokly publish` fails with `export-invalid` after the render.
    - Each element map counts toward the upload limit of 60,000 files, so
      `mokly publish` of a catalogue near the limit can fail with
      `upload-too-large`.

### Features

* **app:** show only a state mark for a ready publication pill ([#840](https://github.com/mokly-ai/mokly-cloud/issues/840)) ([da948d3](https://github.com/mokly-ai/mokly-cloud/commit/da948d3dcd9af4502f1c488ef071f7bf39fab1d2))
* element inspection in the viewer and the core ([f3dadba](https://github.com/mokly-ai/mokly-cloud/commit/f3dadbacbbc8c6b88fbd9037ff2fdaf3004f2b34))
* **frame:** open external links of a frame in a new tab ([#838](https://github.com/mokly-ai/mokly-cloud/issues/838)) ([4f7d664](https://github.com/mokly-ai/mokly-cloud/commit/4f7d66430ad0bc9818c46c6fb4b589fa07716708))
* one mockup catalogue with a cloud part and a design part ([#791](https://github.com/mokly-ai/mokly-cloud/issues/791)) ([90fe409](https://github.com/mokly-ai/mokly-cloud/commit/90fe4090f89e3d1e1e806a3662ade282c721adb1))
* **serve:** answer the build state of Serve at mokly-viewer/build.json ([#813](https://github.com/mokly-ai/mokly-cloud/issues/813)) ([37ad616](https://github.com/mokly-ai/mokly-cloud/commit/37ad6166f7e2da3e3303fd29bf6b9c2b66a48c3d))
* smaller catalogue JSON with index 11 and entry detail 5 ([#832](https://github.com/mokly-ai/mokly-cloud/issues/832)) ([ff92830](https://github.com/mokly-ai/mokly-cloud/commit/ff92830836ad35d00c06ee3ee464e7f2b42ef224))
* **viewer:** dim the canvas frames that are not active ([#825](https://github.com/mokly-ai/mokly-cloud/issues/825)) ([8605688](https://github.com/mokly-ai/mokly-cloud/commit/8605688267fdabba8dde98cb5fee6621b47278b8))


### Bug Fixes

* **deps:** resolve dependency audit findings ([4772e92](https://github.com/mokly-ai/mokly-cloud/commit/4772e92154905477141525d59271cf81581f6609))

## 0.27.0 (2026-12-09)


### Features

* **app:** add key hints and an active row to the branch switcher ([#707](https://github.com/mokly-ai/mokly-cloud/issues/707)) ([812769a](https://github.com/mokly-ai/mokly-cloud/commit/812769a9922ffcf375d1ee876fbcac8edcd3da32))
* **config:** add parts to mokly.config.json ([#789](https://github.com/mokly-ai/mokly-cloud/issues/789)) ([d18f307](https://github.com/mokly-ai/mokly-cloud/commit/d18f307dc8e7a757471e25be2a518c96b54e5c5a))
* **connect:** mokly connect and the cloud link host ([#750](https://github.com/mokly-ai/mokly-cloud/issues/750)) ([50a48cb](https://github.com/mokly-ai/mokly-cloud/commit/50a48cbc5c31f221154fe6f138707520278ec88f))
* **mockups:** draw the desktop download page ([#775](https://github.com/mokly-ai/mokly-cloud/issues/775)) ([b561a50](https://github.com/mokly-ai/mokly-cloud/commit/b561a50c64cd0afa24c4a2a607c7f41b53ad6d49))
* **mokly-cli:** redact only the input of each terminal line ([#790](https://github.com/mokly-ai/mokly-cloud/issues/790)) ([3a7df65](https://github.com/mokly-ai/mokly-cloud/commit/3a7df65c59dac77dcca075001c039f1a8a4f7ffc))
* **serve:** stop Serve when the stdin lifeline of its host ends ([#783](https://github.com/mokly-ai/mokly-cloud/issues/783)) ([fd1eb9a](https://github.com/mokly-ai/mokly-cloud/commit/fd1eb9a3d61cf16f4c6389a8b79b4dc4c07123a9))
* **sidecar:** end the idle esbuild service of build and publish ([#802](https://github.com/mokly-ai/mokly-cloud/issues/802)) ([38e3755](https://github.com/mokly-ai/mokly-cloud/commit/38e3755f4c2e5236cc608825a21c70d19f1faf6b))


### Bug Fixes

* apply the answers to connect items 470, 472, 476, 500 and 536 ([#786](https://github.com/mokly-ai/mokly-cloud/issues/786)) ([4eb670d](https://github.com/mokly-ai/mokly-cloud/commit/4eb670d7feca35e2ffa61846542826e2ef38d7df))
* **ci:** update serde_json for RUSTSEC-2026-0649 and -0650 ([#751](https://github.com/mokly-ai/mokly-cloud/issues/751)) ([45632e9](https://github.com/mokly-ai/mokly-cloud/commit/45632e91798a35914b4f4fc193541ae00a156abd))
* **cloud:** reopen a refused live socket only after a project read ([#719](https://github.com/mokly-ai/mokly-cloud/issues/719)) ([49a2337](https://github.com/mokly-ai/mokly-cloud/commit/49a2337066b3d479f12334dff3e3f75e2ef828a0))
* **deps:** resolve dependency audit findings ([a9ce3cd](https://github.com/mokly-ai/mokly-cloud/commit/a9ce3cdfe6836d3a1dae4997f808593d40def82f))
* **static:** accept stylesheet edits that a reused bundle did not see ([#745](https://github.com/mokly-ai/mokly-cloud/issues/745)) ([fabae2d](https://github.com/mokly-ai/mokly-cloud/commit/fabae2d36de3934c9b8319eae0c37fbf9f287891)), closes [#743](https://github.com/mokly-ai/mokly-cloud/issues/743)
* **viewer:** zoom the canvas, not the page, for a pinch over the chrome ([#763](https://github.com/mokly-ai/mokly-cloud/issues/763)) ([0a83e6a](https://github.com/mokly-ai/mokly-cloud/commit/0a83e6a0a28bf9e3ff2935b168ec20639ec5de8d))


### Performance Improvements

* **build:** encode entry details on the render workers ([#744](https://github.com/mokly-ai/mokly-cloud/issues/744)) ([1de5748](https://github.com/mokly-ai/mokly-cloud/commit/1de57485659075fa0d58a1190b2c41d5c94008bf))
* cheaper instance props across the sidecar boundary ([#759](https://github.com/mokly-ai/mokly-cloud/issues/759)) ([678f5c3](https://github.com/mokly-ai/mokly-cloud/commit/678f5c30700a8e8de3b5b6c2c88e2f4aff70c991))
* cut build memory when most views are added ([#769](https://github.com/mokly-ai/mokly-cloud/issues/769)) ([c9e86a6](https://github.com/mokly-ai/mokly-cloud/commit/c9e86a6cbe88cd814daf6d6d49c72c4f59aae92e))

## 0.26.0 (2026-12-06)


### Features

* **app:** add Create workspace to the viewer and a way back ([#686](https://github.com/mokly-ai/mokly-cloud/issues/686)) ([5ce5d15](https://github.com/mokly-ai/mokly-cloud/commit/5ce5d15617f99f1aff4b3f666d59fc08c24f76b0))
* **catalogue:** serve the cloud's own frame probe to every publication ([#677](https://github.com/mokly-ai/mokly-cloud/issues/677)) ([4db352f](https://github.com/mokly-ai/mokly-cloud/commit/4db352f823d0889859ccfe2434fd04dae9e99c9a))
* **cloud-builds:** keep running builds alive through API deploys ([#668](https://github.com/mokly-ai/mokly-cloud/issues/668)) ([56c586e](https://github.com/mokly-ai/mokly-cloud/commit/56c586ed080c5ac1865f48d8ed68a3230301c47e))
* **cloud:** add the live channel and live build updates ([#704](https://github.com/mokly-ai/mokly-cloud/issues/704)) ([e3f3c91](https://github.com/mokly-ai/mokly-cloud/commit/e3f3c91a1d3eb7d0c5541fb221ea40b0e13d9950))
* **storybook:** support Storybook projects and the Vite adapter ([#664](https://github.com/mokly-ai/mokly-cloud/issues/664)) ([e7631be](https://github.com/mokly-ai/mokly-cloud/commit/e7631becff6bceedc0b64a2a218b4523b9e402fc))
* **ui:** draw each comparison evidence file as a card ([#714](https://github.com/mokly-ai/mokly-cloud/issues/714)) ([a1c740c](https://github.com/mokly-ai/mokly-cloud/commit/a1c740caaa9ce66047d5225fd777597fd4d1e846))
* **viewer:** keep the canvas view across entries of the same layout ([#691](https://github.com/mokly-ai/mokly-cloud/issues/691)) ([34d63bc](https://github.com/mokly-ai/mokly-cloud/commit/34d63bcf64feb2b67bcecd0064d745a50b73c221))
* **viewer:** show how long a build ran on its card ([#694](https://github.com/mokly-ai/mokly-cloud/issues/694)) ([9feb888](https://github.com/mokly-ai/mokly-cloud/commit/9feb888ea08ce43e697b60a621683ed709671e06))


### Bug Fixes

* **css:** keep changed custom properties only where their rule matches ([#701](https://github.com/mokly-ai/mokly-cloud/issues/701)) ([668a8c6](https://github.com/mokly-ai/mokly-cloud/commit/668a8c65d7609bf4c46f70848e6faef3d7d65889))
* **deps:** resolve dependency audit findings ([793055b](https://github.com/mokly-ai/mokly-cloud/commit/793055b91a403002f33389b82d2c67b7060b9b24))
* **ui:** let the whole viewer top bar move the Mac window ([#692](https://github.com/mokly-ai/mokly-cloud/issues/692)) ([8e8b3d0](https://github.com/mokly-ai/mokly-cloud/commit/8e8b3d08b91f2374ec895dd2b8f24288cc4f6fe8))


### Performance Improvements

* **build:** send each view through all stages in one pass ([#734](https://github.com/mokly-ai/mokly-cloud/issues/734)) ([ddb4bd3](https://github.com/mokly-ai/mokly-cloud/commit/ddb4bd3109c9634ead612fc67e42421f387db0cd))
* **capture:** keep more views within each capture's bound ([#681](https://github.com/mokly-ai/mokly-cloud/issues/681)) ([406de1f](https://github.com/mokly-ai/mokly-cloud/commit/406de1f5f08fa6ea4ec785306a82770d2d4235e5))
* **cli:** turn off transparent huge pages for the core on Linux ([#687](https://github.com/mokly-ai/mokly-cloud/issues/687)) ([68a6f69](https://github.com/mokly-ai/mokly-cloud/commit/68a6f6904db2d017f418f0db39384970d11cb3e6))
* **compare:** skip the base usage read of same-document views ([#680](https://github.com/mokly-ai/mokly-cloud/issues/680)) ([1a86f51](https://github.com/mokly-ai/mokly-cloud/commit/1a86f5182dc3a32e8d9b429c00f07017ba9049fc))
* **css:** stop at the first match when one is enough ([668a8c6](https://github.com/mokly-ai/mokly-cloud/commit/668a8c65d7609bf4c46f70848e6faef3d7d65889))
* **graph:** keep each generated stylesheet's text for the captures ([#684](https://github.com/mokly-ai/mokly-cloud/issues/684)) ([807aaed](https://github.com/mokly-ai/mokly-cloud/commit/807aaedcc6f776fb6f2081b6e02719ac4416ab7f))
* **render:** win back the build time of the Storybook merge ([#698](https://github.com/mokly-ai/mokly-cloud/issues/698)) ([584b8cb](https://github.com/mokly-ai/mokly-cloud/commit/584b8cb1afde76cd5632109147087ae61dca0548))
* **sidecar:** cheaper marker reads, source paths, and responses ([#674](https://github.com/mokly-ai/mokly-cloud/issues/674)) ([76ded24](https://github.com/mokly-ai/mokly-cloud/commit/76ded24d712ee91c326526fa42f2b5e457b01439))

## 0.25.1 (2026-12-02)


### Bug Fixes

* **deps:** accept two new tar advisories until 2027-01-02 ([#673](https://github.com/mokly-ai/mokly-cloud/issues/673)) ([da5f1e6](https://github.com/mokly-ai/mokly-cloud/commit/da5f1e6710f257549455f47893449d4a1989be4a))


### Performance Improvements

* **static:** skip snapshot renders that the comparison already proved ([#671](https://github.com/mokly-ai/mokly-cloud/issues/671)) ([90509ea](https://github.com/mokly-ai/mokly-cloud/commit/90509eac93d9d857a4079f44803de8762aa53ff0))

## 0.25.0 (2026-12-02)


### ⚠ BREAKING CHANGES

* keep screen index folders as folders and list no variants in nav ([#646](https://github.com/mokly-ai/mokly-cloud/issues/646))
* **viewer:** the frame probe wire moves to version 5. A host that speaks only version 4 no longer mounts pages that this release builds. listenForCanvasInput now returns an object with dispose and scroll.

### Features

* keep screen index folders as folders and list no variants in nav ([#646](https://github.com/mokly-ai/mokly-cloud/issues/646)) ([a52bb07](https://github.com/mokly-ai/mokly-cloud/commit/a52bb078a337037d809331af1c27d78e41d989ab))
* show progress in build and publish output and cloud build logs ([#647](https://github.com/mokly-ai/mokly-cloud/issues/647)) ([cb60de0](https://github.com/mokly-ai/mokly-cloud/commit/cb60de072229c233bb982c72ce14054abb31ae5d))
* **site:** send signed-in readers from the home to the dashboard ([#663](https://github.com/mokly-ai/mokly-cloud/issues/663)) ([7a13a47](https://github.com/mokly-ai/mokly-cloud/commit/7a13a47f403e0aaa9c44e8bfb3de8c6c6722bca0))
* **static:** write comparison copies by reference ([#667](https://github.com/mokly-ai/mokly-cloud/issues/667)) ([deb0bcc](https://github.com/mokly-ai/mokly-cloud/commit/deb0bcc133ed55ec72a9b37906b51bd0a0852077))
* **viewer:** pan the canvas over frames that are not active ([#642](https://github.com/mokly-ai/mokly-cloud/issues/642)) ([30f5f86](https://github.com/mokly-ai/mokly-cloud/commit/30f5f86d77245d820144309255b495c2fd0845e8))


### Bug Fixes

* **deps:** resolve dependency audit findings ([#624](https://github.com/mokly-ai/mokly-cloud/issues/624)) ([2a39a23](https://github.com/mokly-ai/mokly-cloud/commit/2a39a235c0f6e6d8398fffb11c0dc1918c7bcdd9))


### Performance Improvements

* **capture:** keep captures at full CPU in build and publish ([#662](https://github.com/mokly-ai/mokly-cloud/issues/662)) ([09dffa7](https://github.com/mokly-ai/mokly-cloud/commit/09dffa72de250390691bb53ed7a2a627374fd34b))
* **compare:** prepare uncaptured views on workers in build and publish ([#654](https://github.com/mokly-ai/mokly-cloud/issues/654)) ([5a8de4f](https://github.com/mokly-ai/mokly-cloud/commit/5a8de4f2c0396bc418b7908a461bbff32570881b))
* **publications:** reserve upload plan files with set-based statements ([#651](https://github.com/mokly-ai/mokly-cloud/issues/651)) ([a7ff9b8](https://github.com/mokly-ai/mokly-cloud/commit/a7ff9b8bf63f31d9080421b72d9548dd98b01383))
* **publish:** stage the private build in /var/tmp on Linux ([#655](https://github.com/mokly-ai/mokly-cloud/issues/655)) ([0c087e5](https://github.com/mokly-ai/mokly-cloud/commit/0c087e5ce21225d3b7f7e69619ee581fd50f79cc))
* **sidecar:** splice rendered markup in one pass ([#665](https://github.com/mokly-ai/mokly-cloud/issues/665)) ([3205652](https://github.com/mokly-ai/mokly-cloud/commit/3205652bf6f2c3fdebde808f7934980bd8b1bed8))
* **static:** project entry workspaces on the render workers ([#652](https://github.com/mokly-ai/mokly-cloud/issues/652)) ([8e8f6a8](https://github.com/mokly-ai/mokly-cloud/commit/8e8f6a8edfd6d2162ff6408920305dc7cff34b7e))

## 0.24.0 (2026-12-01)


### Features

* **cloud-builds:** turn on build swap in the template start command ([#631](https://github.com/mokly-ai/mokly-cloud/issues/631)) ([8aab29a](https://github.com/mokly-ai/mokly-cloud/commit/8aab29acb1ddc757ee9dc4baf842486d675516d2))
* **cloud:** add npm run dev:cloud to start the local stack ([#530](https://github.com/mokly-ai/mokly-cloud/issues/530)) ([1e63e25](https://github.com/mokly-ai/mokly-cloud/commit/1e63e25a8eec93280a09a5800dd0edf8823627a2))
* **infra:** list gzip Blob bodies in every Mokly Cloud environment ([#622](https://github.com/mokly-ai/mokly-cloud/issues/622)) ([022d2d4](https://github.com/mokly-ai/mokly-cloud/commit/022d2d4bfddf569a80da876f2452623b36d5072c))
* **infra:** list gzip Blob bodies in PR previews ([#620](https://github.com/mokly-ai/mokly-cloud/issues/620)) ([656e4b0](https://github.com/mokly-ai/mokly-cloud/commit/656e4b08e9586b54adc1acb23a943748dd98b479))
* **static:** stream build output to disk and read it back on publish ([#629](https://github.com/mokly-ai/mokly-cloud/issues/629)) ([bfb41cf](https://github.com/mokly-ai/mokly-cloud/commit/bfb41cfe875d487b6b68212a499ecf81a0d940bf))


### Bug Fixes

* **deps:** update cross-spawn and resolve the audit findings ([#641](https://github.com/mokly-ai/mokly-cloud/issues/641)) ([d6598ff](https://github.com/mokly-ai/mokly-cloud/commit/d6598ffd51557ad9c5086512e72a8e08a81659b3))
* **frame:** mount screen frames in hosts on their own scheme ([#633](https://github.com/mokly-ai/mokly-cloud/issues/633)) ([b267fde](https://github.com/mokly-ai/mokly-cloud/commit/b267fde0e90c0e567d184667d1ae65ca1b4f2b01))
* **release:** prove the release commit when main moves before merge ([#621](https://github.com/mokly-ai/mokly-cloud/issues/621)) ([7360855](https://github.com/mokly-ai/mokly-cloud/commit/7360855461af6850f7d833a60046fdd2f4fa6b7b))
* **viewer:** keep the page in place when Inspect reveals Selection ([#627](https://github.com/mokly-ai/mokly-cloud/issues/627)) ([2b77e61](https://github.com/mokly-ai/mokly-cloud/commit/2b77e612cb08a033c2620f711f2f7b37b767f01b))


### Performance Improvements

* **frame:** stop large published pages from hanging the frame probe ([#634](https://github.com/mokly-ai/mokly-cloud/issues/634)) ([ab5d858](https://github.com/mokly-ai/mokly-cloud/commit/ab5d858c42825f266af44301bc8296aba6228038))
* **static:** render assembly views in parallel, write them in order ([#639](https://github.com/mokly-ai/mokly-cloud/issues/639)) ([d215565](https://github.com/mokly-ai/mokly-cloud/commit/d2155653abb85b8434478b4ade71a70f60d72cda))

## 0.23.0 (2026-11-29)


### Features

* **cloud-builds:** add 4 GiB of swap to every build sandbox ([#614](https://github.com/mokly-ai/mokly-cloud/issues/614)) ([f8efa52](https://github.com/mokly-ai/mokly-cloud/commit/f8efa5255e79aaf5e399d6133140d74815c3a695))
* **cloud:** give each build attempt thirty minutes ([#616](https://github.com/mokly-ai/mokly-cloud/issues/616)) ([2b6c093](https://github.com/mokly-ai/mokly-cloud/commit/2b6c0933ba2f576a812ba0480444534cc23868da))
* **cloud:** make each list row one link or button over the whole row ([#600](https://github.com/mokly-ai/mokly-cloud/issues/600)) ([201b2c3](https://github.com/mokly-ai/mokly-cloud/commit/201b2c3eb9486e431fff4c3829eee63c5b682c1e))
* **model:** write compact JSON for every exported JSON file ([#610](https://github.com/mokly-ai/mokly-cloud/issues/610)) ([ff62ce8](https://github.com/mokly-ai/mokly-cloud/commit/ff62ce848a3b5fbdead47b976e37bf7ed66d3773))
* raise upload limits so large catalogues publish ([#615](https://github.com/mokly-ai/mokly-cloud/issues/615)) ([7e9b0e7](https://github.com/mokly-ai/mokly-cloud/commit/7e9b0e7b368cba08e3c70912f963aeda7ae71700))


### Bug Fixes

* **cloud:** bound API memory at the new upload limits ([7e9b0e7](https://github.com/mokly-ai/mokly-cloud/commit/7e9b0e7b368cba08e3c70912f963aeda7ae71700))
* **desktop:** show Check for updates in a Help menu on every platform ([#604](https://github.com/mokly-ai/mokly-cloud/issues/604)) ([716a328](https://github.com/mokly-ai/mokly-cloud/commit/716a3285e47ff1e84a6b5d5f86c9f627237af92d))
* **frame:** name preview pages that an earlier Mokly built ([#602](https://github.com/mokly-ai/mokly-cloud/issues/602)) ([dc1c617](https://github.com/mokly-ai/mokly-cloud/commit/dc1c617cc8080a098867f0644788b8d41d65c2fa))

## 0.22.0 (2026-11-27)


### ⚠ BREAKING CHANGES

* redesign the site, the viewer and the cloud chrome in Canvas ([#488](https://github.com/mokly-ai/mokly-cloud/issues/488))

### Features

* **app:** draw the publication pill as one Button with a content node ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))
* **build-template:** start the template from Debian and release v8 ([#588](https://github.com/mokly-ai/mokly-cloud/issues/588)) ([215f094](https://github.com/mokly-ai/mokly-cloud/commit/215f094f96273272763d081fb541590e159ec653))
* **config:** add moduleResolution.sourcePackages and ignored-module ([#596](https://github.com/mokly-ai/mokly-cloud/issues/596)) ([c345aa0](https://github.com/mokly-ai/mokly-cloud/commit/c345aa04ad76c0dcfd15e3fe437ff1a3b28c9796))
* **desktop:** publish each release as the latest full release ([#496](https://github.com/mokly-ai/mokly-cloud/issues/496)) ([10a30af](https://github.com/mokly-ai/mokly-cloud/commit/10a30afe44f064aef406526c5a5f11640ee367b5))
* **desktop:** put the Mac window buttons in the app's top bar ([#397](https://github.com/mokly-ai/mokly-cloud/issues/397)) ([1a5d2b2](https://github.com/mokly-ai/mokly-cloud/commit/1a5d2b2418b82556afebdaaf35e8506e6c04c79f))
* **desktop:** release from a release pull request with safe Mac updates ([#423](https://github.com/mokly-ai/mokly-cloud/issues/423)) ([e75947e](https://github.com/mokly-ai/mokly-cloud/commit/e75947e27e580ac7b840f95a65f059d812b36810))
* **mockups:** name the Desktop viewport in the drawn Share link ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))
* **preview:** sign in to PR previews with a shared preview password ([#563](https://github.com/mokly-ai/mokly-cloud/issues/563)) ([895ad2d](https://github.com/mokly-ai/mokly-cloud/commit/895ad2d1c60a67118deccdaacc613711261640b2))
* redesign the site, the viewer and the cloud chrome in Canvas ([#488](https://github.com/mokly-ai/mokly-cloud/issues/488)) ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))
* **sidecar:** load workspace package sources in base renders ([#501](https://github.com/mokly-ai/mokly-cloud/issues/501)) ([8976079](https://github.com/mokly-ai/mokly-cloud/commit/89760791f5881d19e0abb7b11f99b838b10ba789))
* **site:** send Get started to sign-up and label the CLI action Docs ([#500](https://github.com/mokly-ai/mokly-cloud/issues/500)) ([f12243f](https://github.com/mokly-ai/mokly-cloud/commit/f12243f4cc30a7dd73309acbd6c17d973acad707))
* **ui:** add the Swipe mode, the Swipe divider and the side tag of a frame ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))
* **viewer:** add the data and keys of the Changes tab ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))


### Bug Fixes

* **app:** keep the viewer mounted when a panel closes ([#522](https://github.com/mokly-ai/mokly-cloud/issues/522)) ([5a9f080](https://github.com/mokly-ai/mokly-cloud/commit/5a9f08007323a70332b9b664eeffbdd57e11e6c6))
* **app:** keep the waiting account placeholder a window drag area ([618153c](https://github.com/mokly-ai/mokly-cloud/commit/618153c0611a39f2dcd35cd4bc40b5bcf093ec2f))
* **app:** let the avatar open the account menu in the Mac app ([#514](https://github.com/mokly-ai/mokly-cloud/issues/514)) ([618153c](https://github.com/mokly-ai/mokly-cloud/commit/618153c0611a39f2dcd35cd4bc40b5bcf093ec2f))
* apply the flaky-test decisions of 2026-11-26 ([#552](https://github.com/mokly-ai/mokly-cloud/issues/552)) ([4d48e98](https://github.com/mokly-ai/mokly-cloud/commit/4d48e981059442f16fb7dac2d5823519438212c5))
* **build-template:** give the template Git 2.56.1 and probe Git 2.43 ([#568](https://github.com/mokly-ai/mokly-cloud/issues/568)) ([1ce3ed0](https://github.com/mokly-ai/mokly-cloud/commit/1ce3ed0beba4732210dc715ea723f65fcfc2cfdc))
* **build-template:** keep the base toolchain and give Git PCRE2 (v6) ([#571](https://github.com/mokly-ai/mokly-cloud/issues/571)) ([c9b6697](https://github.com/mokly-ai/mokly-cloud/commit/c9b66976f148d664bc6df64728be6c97d1b1e4ac))
* **build-template:** remove the base image's npm and release v3 ([#554](https://github.com/mokly-ai/mokly-cloud/issues/554)) ([b5bcb1b](https://github.com/mokly-ai/mokly-cloud/commit/b5bcb1ba4efdecaeaad310c19d52a322649701a8))
* **ci:** flaky viewer readiness test sees a late hover ([#507](https://github.com/mokly-ai/mokly-cloud/issues/507)) ([894f5f4](https://github.com/mokly-ai/mokly-cloud/commit/894f5f4ddec7a1da56908e30bf34c6357560c2bf))
* **cloud-builds:** pin the E2B adapter whose one-shot create E2B accepts ([#510](https://github.com/mokly-ai/mokly-cloud/issues/510)) ([6fbcfa8](https://github.com/mokly-ai/mokly-cloud/commit/6fbcfa806a9e070bc94250c82de19379de4987b1))
* **mkc-publications:** log why a build attempt ends as infrastructure ([#532](https://github.com/mokly-ai/mokly-cloud/issues/532)) ([1f2f000](https://github.com/mokly-ai/mokly-cloud/commit/1f2f00024091ccbde101cbb0af9c3ca4413672b9))
* **platform:** a process reaped during a Linux tree walk is gone ([86f6755](https://github.com/mokly-ai/mokly-cloud/commit/86f675549e89abecae6f68f3b167f709cb88e712))
* **platform:** keep the root unreaped until tree cleanup ends ([#557](https://github.com/mokly-ai/mokly-cloud/issues/557)) ([63f827c](https://github.com/mokly-ai/mokly-cloud/commit/63f827c2be012263d07d4f247cfb1cb26cfc1ca6))
* **postcss:** refresh stylesheets after observed config edits ([#462](https://github.com/mokly-ai/mokly-cloud/issues/462)) ([134d1c0](https://github.com/mokly-ai/mokly-cloud/commit/134d1c04b8951804c0f0caf62a1fab319a5f4a06))
* **render:** a cancelled render store operation is not a store fault ([86f6755](https://github.com/mokly-ai/mokly-cloud/commit/86f675549e89abecae6f68f3b167f709cb88e712))
* **render:** preserve store hits during index maintenance ([#456](https://github.com/mokly-ai/mokly-cloud/issues/456)) ([85af99d](https://github.com/mokly-ai/mokly-cloud/commit/85af99d752d81376d9802dcf878be13b2fd86ee7))
* **serve:** keep queued background renders in request order ([#447](https://github.com/mokly-ai/mokly-cloud/issues/447)) ([783d791](https://github.com/mokly-ai/mokly-cloud/commit/783d7919b9e3c12564b4eff9fdd5c1449adee7cd))
* **sidecar:** start a prepared PostCSS child only from prepareContext ([#475](https://github.com/mokly-ai/mokly-cloud/issues/475)) ([a2ae563](https://github.com/mokly-ai/mokly-cloud/commit/a2ae5636010353d9ed2cdf1c037805b6bb5b5dd6))
* **site:** start the Copy and search islands on a page that never goes idle ([398cf4c](https://github.com/mokly-ai/mokly-cloud/commit/398cf4c2576f87394f278d09920a4e0a1e555b7c))
* **test:** apply the decisions on the open flaky-test items ([#558](https://github.com/mokly-ai/mokly-cloud/issues/558)) ([a006e6a](https://github.com/mokly-ai/mokly-cloud/commit/a006e6a99e5ec9570f5d12e0092a146b14167657))
* **test:** fix root causes of flaky follow-ups B and new CI flakes ([#550](https://github.com/mokly-ai/mokly-cloud/issues/550)) ([c964390](https://github.com/mokly-ai/mokly-cloud/commit/c9643901fab931ff040be62ba23117b7ea34d71d))
* **test:** fix root causes of flaky viewer and browser tests ([#526](https://github.com/mokly-ai/mokly-cloud/issues/526)) ([bde3f11](https://github.com/mokly-ai/mokly-cloud/commit/bde3f11a16e7fb28e17343510742328bde79faaf))
* **test:** keep owner closing markers and record manager exit status ([#559](https://github.com/mokly-ai/mokly-cloud/issues/559)) ([af0032a](https://github.com/mokly-ai/mokly-cloud/commit/af0032aa9283cc4c02090d6ee001e313ce49ac34))
* **test:** remove the races of the render writer and hang clock tests ([#543](https://github.com/mokly-ai/mokly-cloud/issues/543)) ([b343edf](https://github.com/mokly-ai/mokly-cloud/commit/b343edfbc0c9d5874d0a627bc898e9644b5601d5))
* **test:** remove the root causes of eight flaky Rust tests ([#523](https://github.com/mokly-ai/mokly-cloud/issues/523)) ([86f6755](https://github.com/mokly-ai/mokly-cloud/commit/86f675549e89abecae6f68f3b167f709cb88e712))
* **test:** remove the sources of three flaky cloud tests ([#521](https://github.com/mokly-ai/mokly-cloud/issues/521)) ([398cf4c](https://github.com/mokly-ai/mokly-cloud/commit/398cf4c2576f87394f278d09920a4e0a1e555b7c))
* **test:** resolve the published CLI install as of its release ([398cf4c](https://github.com/mokly-ai/mokly-cloud/commit/398cf4c2576f87394f278d09920a4e0a1e555b7c))
* **test:** wait for the way back before pressing it ([398cf4c](https://github.com/mokly-ai/mokly-cloud/commit/398cf4c2576f87394f278d09920a4e0a1e555b7c))
* **viewer:** hold each version of Side by side in its version's layer ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))


### Performance Improvements

* **changes:** integrate miss-first base capture with render store ([#452](https://github.com/mokly-ai/mokly-cloud/issues/452)) ([77021d8](https://github.com/mokly-ai/mokly-cloud/commit/77021d88cf483f56943b7ebaea462ca787c29951))
* **cli:** shorten mimalloc's purge delay after Serve's first Changes ([#482](https://github.com/mokly-ai/mokly-cloud/issues/482)) ([9639d0a](https://github.com/mokly-ai/mokly-cloud/commit/9639d0a5cf21472fea3bdcca40cd796f2d343ed3))
* **dev:** skip unchanged builds and unused fixtures in local runs ([#536](https://github.com/mokly-ai/mokly-cloud/issues/536)) ([84d9f85](https://github.com/mokly-ai/mokly-cloud/commit/84d9f85ca890efd4d6adbd16749362009bc2edc1))
* **graph:** reuse unchanged render keys after Serve edits ([#455](https://github.com/mokly-ai/mokly-cloud/issues/455)) ([6c203b9](https://github.com/mokly-ai/mokly-cloud/commit/6c203b9154a3ea8169b9eda31612ed26e707a30c))
* **render:** batch base module lookups and optimise hash crates ([#553](https://github.com/mokly-ai/mokly-cloud/issues/553)) ([429d04c](https://github.com/mokly-ai/mokly-cloud/commit/429d04c4d18ee6715d5c7bed4eb155d9db54ba26))
* **render:** compile independent startup class-map stylesheets in parallel ([#451](https://github.com/mokly-ai/mokly-cloud/issues/451)) ([8ce9a1e](https://github.com/mokly-ai/mokly-cloud/commit/8ce9a1ee8250cb42ded55fdf463997f93b4129e3))
* **render:** prepare PostCSS during Serve startup ([#464](https://github.com/mokly-ai/mokly-cloud/issues/464)) ([d596e4a](https://github.com/mokly-ai/mokly-cloud/commit/d596e4aa3a0fa86f30a768996f1347ed82e22249))
* **serve:** compress JSON and revalidate resources at stable URLs ([#485](https://github.com/mokly-ai/mokly-cloud/issues/485)) ([720b1f8](https://github.com/mokly-ai/mokly-cloud/commit/720b1f85b6176f7ce31611d97ebc13aa23b4228a))
* **serve:** keep sidecars busy during the head usage pass ([#408](https://github.com/mokly-ai/mokly-cloud/issues/408)) ([cb233fb](https://github.com/mokly-ai/mokly-cloud/commit/cb233fb50af71725ed464bfb1df08ab5463c5280))
* **serve:** overlap base preparation with head usage ([#461](https://github.com/mokly-ai/mokly-cloud/issues/461)) ([87e8984](https://github.com/mokly-ai/mokly-cloud/commit/87e8984cf3a5ae140f02066ea5ccb9473caa0808))
* **serve:** overlap fresh PostCSS setup with bundling ([#459](https://github.com/mokly-ai/mokly-cloud/issues/459)) ([793d0c7](https://github.com/mokly-ai/mokly-cloud/commit/793d0c77d1b096eb988e681963be4bca7a8df353))
* **serve:** prepare the PostCSS context of Serve base attempts ([#479](https://github.com/mokly-ai/mokly-cloud/issues/479)) ([3362e25](https://github.com/mokly-ai/mokly-cloud/commit/3362e250d0da1d5d60b0ac968628e6e473c05507))
* **serve:** reuse plans across editor file additions ([#450](https://github.com/mokly-ai/mokly-cloud/issues/450)) ([45a5f33](https://github.com/mokly-ai/mokly-cloud/commit/45a5f33e3d106ae8c4faa5802d039f3d6f7d3203))
* **serve:** reuse proven head validation facts ([#466](https://github.com/mokly-ai/mokly-cloud/issues/466)) ([27ffad4](https://github.com/mokly-ai/mokly-cloud/commit/27ffad4b2367d65a894a03cf037344b3833db8a9))
* **serve:** shorten the serial work after each edit ([#472](https://github.com/mokly-ai/mokly-cloud/issues/472)) ([cb8067b](https://github.com/mokly-ai/mokly-cloud/commit/cb8067bb2cddaa628892cd2bcd2989c8d2133cb0))
* **serve:** shorten the warm edit bundle ([#469](https://github.com/mokly-ai/mokly-cloud/issues/469)) ([765ffa5](https://github.com/mokly-ai/mokly-cloud/commit/765ffa5560acc9089a23dfbf9a7c4e30f78c8694))
* **sidecar:** cache parsed export names across generations ([#468](https://github.com/mokly-ai/mokly-cloud/issues/468)) ([6f952f4](https://github.com/mokly-ai/mokly-cloud/commit/6f952f42f5dd6fdad507f2ec2d8578d287226cf6))
* **sidecar:** index the style registry of each generation ([#487](https://github.com/mokly-ai/mokly-cloud/issues/487)) ([551d378](https://github.com/mokly-ai/mokly-cloud/commit/551d378db2b5ae73793ae7562f69852d20b61c57))
* **sidecar:** keep one esbuild context for guarded edit compiles ([#478](https://github.com/mokly-ai/mokly-cloud/issues/478)) ([c699b35](https://github.com/mokly-ai/mokly-cloud/commit/c699b35d3365a2db600263747537e09f9766e184))
* **sidecar:** reduce bundle reuse read overhead ([#449](https://github.com/mokly-ai/mokly-cloud/issues/449)) ([e331ad6](https://github.com/mokly-ai/mokly-cloud/commit/e331ad64bb684b0c6049ef6b0a7ec92af44f4dde))
* **sidecar:** resolve safe relative imports in esbuild during planned edit compiles ([#448](https://github.com/mokly-ai/mokly-cloud/issues/448)) ([e69db4c](https://github.com/mokly-ai/mokly-cloud/commit/e69db4ce847412d5807cff4f7d56c3bc705704a5))
* **sidecar:** return references for restored bundle reuse ([#465](https://github.com/mokly-ai/mokly-cloud/issues/465)) ([249fa1a](https://github.com/mokly-ai/mokly-cloud/commit/249fa1aa5f5fb1ffab7dd9e3d5bd589f0019e38a))
* **sidecar:** shorten bundle response work ([#463](https://github.com/mokly-ai/mokly-cloud/issues/463)) ([3771114](https://github.com/mokly-ai/mokly-cloud/commit/377111494bdaa6955f90233190a64acdbf4f6963))
* **sidecar:** skip repeated work in the plan-candidate collector ([#481](https://github.com/mokly-ai/mokly-cloud/issues/481)) ([439c6bb](https://github.com/mokly-ai/mokly-cloud/commit/439c6bb9920cd6bfc751976e8c4a44f9d7352a9f))
* **sidecar:** start the PostCSS child before the bundle cache read ([#470](https://github.com/mokly-ai/mokly-cloud/issues/470)) ([1a2534d](https://github.com/mokly-ai/mokly-cloud/commit/1a2534d03e0764809ef3386bcfbfcceee47cabd3))
* **viewer:** reuse unchanged data across Serve publications ([#483](https://github.com/mokly-ai/mokly-cloud/issues/483)) ([10800ce](https://github.com/mokly-ai/mokly-cloud/commit/10800cee95451b4da6a584dbef7756cd3cbbfd31))

## 0.21.0 (2026-11-20)


### Features

* **viewer:** hide removed entries from the All filter ([#417](https://github.com/mokly-ai/mokly-cloud/issues/417)) ([098d108](https://github.com/mokly-ai/mokly-cloud/commit/098d1080aa305eb92ab7fd891191c021de464f55))


### Bug Fixes

* **viewer:** wait for slow previews and recover focus after Try again ([#428](https://github.com/mokly-ai/mokly-cloud/issues/428)) ([3e09c61](https://github.com/mokly-ai/mokly-cloud/commit/3e09c6150e076abb0caead6fa2af8500087aece9))

## 0.20.0 (2026-11-20)


### Features

* **cache:** reuse compiled bundles across command processes ([#312](https://github.com/mokly-ai/mokly-cloud/issues/312)) ([e60c165](https://github.com/mokly-ai/mokly-cloud/commit/e60c165320bbe8c6f6afef6183ccf4bab496e9e5))
* combine Mokly Cloud into the Mokly repository ([#350](https://github.com/mokly-ai/mokly-cloud/issues/350)) ([5cba4dc](https://github.com/mokly-ai/mokly-cloud/commit/5cba4dc4b9c8f37a1accca72a89263ab25cf05cd))
* **desktop:** open Stripe pages in the system browser ([#405](https://github.com/mokly-ai/mokly-cloud/issues/405)) ([9ef0cde](https://github.com/mokly-ai/mokly-cloud/commit/9ef0cdec7f9b2859f181562baed3254dc4969cf5))
* **ui:** use neutral Graphite greys for the dark theme ([#299](https://github.com/mokly-ai/mokly-cloud/issues/299)) ([d83859b](https://github.com/mokly-ai/mokly-cloud/commit/d83859b90e5c8eb72365d4cf45910152461a59bd))


### Bug Fixes

* **api:** name build dead letters in check status help ([#393](https://github.com/mokly-ai/mokly-cloud/issues/393)) ([e5acd1a](https://github.com/mokly-ai/mokly-cloud/commit/e5acd1a25355139eeaa4559b3fed0ade35afabee))
* **app:** apply only the newest session read ([#377](https://github.com/mokly-ai/mokly-cloud/issues/377)) ([525b4d7](https://github.com/mokly-ai/mokly-cloud/commit/525b4d7e505c1ebc7a3c18cd6f2a58bcd3630b2d))
* **app:** preserve Checkout query while settings routes wait ([#388](https://github.com/mokly-ai/mokly-cloud/issues/388)) ([904d1a3](https://github.com/mokly-ai/mokly-cloud/commit/904d1a3e93d1d08b289764a67540ba24450a8aac))
* **app:** preserve GitHub flows after late answers ([#390](https://github.com/mokly-ai/mokly-cloud/issues/390)) ([3bf6e3c](https://github.com/mokly-ai/mokly-cloud/commit/3bf6e3c9a965c434a757f552d0a1fcb7b3f4eda8))
* **auth:** bound prune deletes by batch and deadline ([#389](https://github.com/mokly-ai/mokly-cloud/issues/389)) ([be8a41a](https://github.com/mokly-ai/mokly-cloud/commit/be8a41a9cfc21ed1aeae1bd201614befde42aa73))
* **catalogue:** one containment rule for a linked repository root ([#365](https://github.com/mokly-ai/mokly-cloud/issues/365)) ([ea5a7ef](https://github.com/mokly-ai/mokly-cloud/commit/ea5a7ef3d16d2e627cd71d8eee23b8130204065d))
* **catalogue:** preserve chunk origins after empty end tags ([#391](https://github.com/mokly-ai/mokly-cloud/issues/391)) ([e272615](https://github.com/mokly-ai/mokly-cloud/commit/e272615f206e31c85bb435fae78c60f93cd178f4))
* **cli:** install the latest release on every Node version ([#298](https://github.com/mokly-ai/mokly-cloud/issues/298)) ([f380e94](https://github.com/mokly-ai/mokly-cloud/commit/f380e94622413abb00c6d515fbb8a723c83f4e7d))
* **cli:** print base diagnostic location lists on following lines ([#374](https://github.com/mokly-ai/mokly-cloud/issues/374)) ([162b797](https://github.com/mokly-ai/mokly-cloud/commit/162b7974a1412a8f6d7128c11f1a677be936bd83))
* **cli:** print the full scripts recovery hint in rich errors ([#364](https://github.com/mokly-ai/mokly-cloud/issues/364)) ([38e574a](https://github.com/mokly-ai/mokly-cloud/commit/38e574a1938591a37e1c6a5bc57eec355b773336))
* **compare:** bound install cleanup after the final stop signal ([#358](https://github.com/mokly-ai/mokly-cloud/issues/358)) ([44eda16](https://github.com/mokly-ai/mokly-cloud/commit/44eda16b8d6374bdacad3fe9b8f53e4a5934c6e7))
* **config:** resolve configured renderer and PostCSS module paths once ([#338](https://github.com/mokly-ai/mokly-cloud/issues/338)) ([4614c4a](https://github.com/mokly-ai/mokly-cloud/commit/4614c4a90acb2e926269979508e652bd60a7ce9b))
* **git:** find missing base objects before reading sizes on every Git version ([#382](https://github.com/mokly-ai/mokly-cloud/issues/382)) ([91e3a45](https://github.com/mokly-ai/mokly-cloud/commit/91e3a454d33ad6ddfa42bdfcf92edf979790a979))
* **git:** own every process of tree reads in a partial clone ([#336](https://github.com/mokly-ai/mokly-cloud/issues/336)) ([e40ac84](https://github.com/mokly-ai/mokly-cloud/commit/e40ac84663bf34d257dcd27e499502fc6767e8a6))
* **infra:** link the alert runbooks in this repository ([5cba4dc](https://github.com/mokly-ai/mokly-cloud/commit/5cba4dc4b9c8f37a1accca72a89263ab25cf05cd))
* **model:** write related document references into catalogue output ([#333](https://github.com/mokly-ai/mokly-cloud/issues/333)) ([1496e47](https://github.com/mokly-ai/mokly-cloud/commit/1496e47bea2cef07b1d6836a2c64b1fffcdda3fc))
* **platform:** keep the call site of each platform I/O error ([#321](https://github.com/mokly-ai/mokly-cloud/issues/321)) ([159231c](https://github.com/mokly-ai/mokly-cloud/commit/159231c31909fd9ef5fd90d3a14ce64f6ac14d78))
* **render:** invalidate stylesheets when resolver inputs change ([#384](https://github.com/mokly-ai/mokly-cloud/issues/384)) ([940ddd7](https://github.com/mokly-ai/mokly-cloud/commit/940ddd7420520c0dbbb1ace89bc3803ddf50b740))
* **render:** keep a hash character in definition module paths ([#329](https://github.com/mokly-ai/mokly-cloud/issues/329)) ([c2d4148](https://github.com/mokly-ai/mokly-cloud/commit/c2d4148c7642fd2a4664b0ad7a0fdf6ccbe64a37))
* **sidecar:** bound default pool growth by available memory ([#330](https://github.com/mokly-ai/mokly-cloud/issues/330)) ([6238d46](https://github.com/mokly-ai/mokly-cloud/commit/6238d465cd29631f8371041f8ea94f96375098ac))
* **sidecar:** classify bundle reuse from actual compiles ([#404](https://github.com/mokly-ai/mokly-cloud/issues/404)) ([a16a623](https://github.com/mokly-ai/mokly-cloud/commit/a16a623e670deca5256ef6a43044f9441abad313))
* **sidecar:** invalidate reuse for earlier mapped import targets ([#343](https://github.com/mokly-ai/mokly-cloud/issues/343)) ([3063dd8](https://github.com/mokly-ai/mokly-cloud/commit/3063dd8d1d429d53ffe7378ab07f3bc61c8016b7))
* **sidecar:** record literal export targets in reuse evidence ([#409](https://github.com/mokly-ai/mokly-cloud/issues/409)) ([70a565d](https://github.com/mokly-ai/mokly-cloud/commit/70a565d46eee9e35dabbc5a63ef4cd3b3dc135d3))
* **sidecar:** stop the startup tree before reaping a partial start ([#406](https://github.com/mokly-ai/mokly-cloud/issues/406)) ([a1d87a3](https://github.com/mokly-ai/mokly-cloud/commit/a1d87a35656966bc5a09415a11e0895cff0b44b4))
* **ui:** size the preview note by its own text, not the host root font ([#373](https://github.com/mokly-ai/mokly-cloud/issues/373)) ([6995b84](https://github.com/mokly-ai/mokly-cloud/commit/6995b84b75465f090ef41c6c0ddb768381b7fde8))
* **viewer:** keep a working preview ready after an inspection error ([#331](https://github.com/mokly-ai/mokly-cloud/issues/331)) ([88b0147](https://github.com/mokly-ai/mokly-cloud/commit/88b014719ab47ccf73d09e18f3cb1594f5ba25cc))
* **viewer:** keep the search when a listed row shows the destination ([#306](https://github.com/mokly-ai/mokly-cloud/issues/306)) ([760a2c2](https://github.com/mokly-ai/mokly-cloud/commit/760a2c2941a706a451e7d010eed8ed7aed5404a6))
* **viewer:** route asynchronous document failures to the catalogue failure state ([#362](https://github.com/mokly-ai/mokly-cloud/issues/362)) ([c2fe4bf](https://github.com/mokly-ai/mokly-cloud/commit/c2fe4bf2a4043e315eb888b86542cb44ec93cce0))


### Performance Improvements

* **cache:** keep evicted documents compact in the render cache ([#291](https://github.com/mokly-ai/mokly-cloud/issues/291)) ([c42755b](https://github.com/mokly-ai/mokly-cloud/commit/c42755bcd71f3b157f96ed9ae84e39e38a3e3ec3))
* **cli:** use mimalloc for the binary's Rust allocations ([#297](https://github.com/mokly-ai/mokly-cloud/issues/297)) ([6d0fcbb](https://github.com/mokly-ai/mokly-cloud/commit/6d0fcbb462751459f1300e8e4de4ceeba5afbdd9))
* **compare:** memoize style scans and skip proven object checks ([#344](https://github.com/mokly-ai/mokly-cloud/issues/344)) ([3e62448](https://github.com/mokly-ai/mokly-cloud/commit/3e624480e5d68080b5188e1a097d0a43b74a6410))
* **compare:** overlap view preparation with ordered comparison ([#296](https://github.com/mokly-ai/mokly-cloud/issues/296)) ([86b7d57](https://github.com/mokly-ai/mokly-cloud/commit/86b7d576598e2d12b039e1693343ad7d1c7d6441))
* **compare:** read captured base usage without document restore ([#301](https://github.com/mokly-ai/mokly-cloud/issues/301)) ([ce654a9](https://github.com/mokly-ai/mokly-cloud/commit/ce654a90c0ad44a86166c195a40ea1236e23dda6))
* **compare:** skip duplicate work for equal documents ([#355](https://github.com/mokly-ai/mokly-cloud/issues/355)) ([9fb9ad1](https://github.com/mokly-ai/mokly-cloud/commit/9fb9ad1f9ac769db5a929555d57e8e0aecafb828))
* **css:** skip reference scans of text that cannot hold a reference ([#293](https://github.com/mokly-ai/mokly-cloud/issues/293)) ([331bf5d](https://github.com/mokly-ai/mokly-cloud/commit/331bf5d4386edebd8f224a96e557e3bd03fb9f77))
* **git:** shorten completion waits for Serve base checks ([#356](https://github.com/mokly-ai/mokly-cloud/issues/356)) ([6e011ca](https://github.com/mokly-ai/mokly-cloud/commit/6e011ca50a3a0e4f74973b19e20fdb9ccfefdcdc))
* **git:** start helper-free Git commands without forking the core ([#295](https://github.com/mokly-ai/mokly-cloud/issues/295)) ([0b82cf6](https://github.com/mokly-ai/mokly-cloud/commit/0b82cf6c0f6396d02db3a6066ed93e02f33183d6))
* **graph:** build render input keys without repeating shared work ([#294](https://github.com/mokly-ai/mokly-cloud/issues/294)) ([20e09f7](https://github.com/mokly-ai/mokly-cloud/commit/20e09f70a8ebd9aa4db5bb351e7dfa0cbd3c58b3))
* **graph:** calculate exporter render keys on render workers ([#303](https://github.com/mokly-ai/mokly-cloud/issues/303)) ([03bedb6](https://github.com/mokly-ai/mokly-cloud/commit/03bedb6ec19d0e51100e82507e00a5b05ecc5c5f))
* **graph:** restore compact documents from binary tree records ([#300](https://github.com/mokly-ai/mokly-cloud/issues/300)) ([794b30a](https://github.com/mokly-ai/mokly-cloud/commit/794b30a9182fba0ac0bed818f18535f4181cb88d))
* **graph:** share link checks within each generation ([#314](https://github.com/mokly-ai/mokly-cloud/issues/314)) ([bc858df](https://github.com/mokly-ai/mokly-cloud/commit/bc858df427b0ffe2cb53dbf3fe35a44e032475cc))
* **render:** end the stamp check at the first changed input ([#341](https://github.com/mokly-ai/mokly-cloud/issues/341)) ([7e81903](https://github.com/mokly-ai/mokly-cloud/commit/7e81903a817dc593260cb88b6c92e6f3ab9a20a7))
* **render:** reuse validated head stylesheets for the base ([#385](https://github.com/mokly-ai/mokly-cloud/issues/385)) ([c6d2fff](https://github.com/mokly-ai/mokly-cloud/commit/c6d2fffa4da42e7b5ff3d2999a301f7cb36e4120))
* **serve:** reuse captured resolution plans on edits ([#316](https://github.com/mokly-ai/mokly-cloud/issues/316)) ([be242a6](https://github.com/mokly-ai/mokly-cloud/commit/be242a628db21c24212b105c5a1f7277de2e8a29))
* **serve:** reuse proven view comparisons after edits ([#310](https://github.com/mokly-ai/mokly-cloud/issues/310)) ([f13a5d9](https://github.com/mokly-ai/mokly-cloud/commit/f13a5d9794a7d8531cb6a689d600f11df5797e8f))
* **serve:** reuse rendered documents after a restart ([#394](https://github.com/mokly-ai/mokly-cloud/issues/394)) ([104123b](https://github.com/mokly-ai/mokly-cloud/commit/104123bb7242877c6d719b15096ac9c330b5e882))
* **serve:** reuse the adopted watch plan when its inputs are equal ([#347](https://github.com/mokly-ai/mokly-cloud/issues/347)) ([6ae96ed](https://github.com/mokly-ai/mokly-cloud/commit/6ae96ed0852e20ec1b2f4b64a6b59cdac458e894))
* **serve:** reuse the kept base across Changes classifications ([#307](https://github.com/mokly-ai/mokly-cloud/issues/307)) ([b881bff](https://github.com/mokly-ai/mokly-cloud/commit/b881bfffb7a8b8bbb273792a0cdce0b750368a70))
* **server:** reuse equal detail publications across Serve phases ([#305](https://github.com/mokly-ai/mokly-cloud/issues/305)) ([f0c572b](https://github.com/mokly-ai/mokly-cloud/commit/f0c572b49a21ac6d6ff7ce21774ba1327bbfb0c5))
* **sidecar:** cut JavaScript work in each bundle call ([#319](https://github.com/mokly-ai/mokly-cloud/issues/319)) ([a44e401](https://github.com/mokly-ai/mokly-cloud/commit/a44e40119476ffadd1414a62855a0ce75aacc4e6))
* **sidecar:** keep head bundles on idle compiler processes ([#363](https://github.com/mokly-ai/mokly-cloud/issues/363)) ([3a9ca57](https://github.com/mokly-ai/mokly-cloud/commit/3a9ca57f37b5be004a68e8591926311f84ed059e))
* **sidecar:** keep head workers ready after base work ([#313](https://github.com/mokly-ai/mokly-cloud/issues/313)) ([24b238c](https://github.com/mokly-ai/mokly-cloud/commit/24b238ca400e949684267636fff39785ddded399))
* **sidecar:** prefer idle holders of the requested generation ([#315](https://github.com/mokly-ai/mokly-cloud/issues/315)) ([2e6bde9](https://github.com/mokly-ai/mokly-cloud/commit/2e6bde9c296e8bd12c16edeb2c23fbd2309b010b))
* **sidecar:** reduce work in each bundle compile ([#311](https://github.com/mokly-ai/mokly-cloud/issues/311)) ([bc4f4cc](https://github.com/mokly-ai/mokly-cloud/commit/bc4f4cc401f871e2fb3f4fd3be65f2d6533f524f))
* **sidecar:** warm up returned head processes while Serve is idle ([#351](https://github.com/mokly-ai/mokly-cloud/issues/351)) ([a2f61eb](https://github.com/mokly-ai/mokly-cloud/commit/a2f61eb53ddaa76f5ce08b60a30932207f5b6ebc))

## 0.19.0 (2026-11-12)


### ⚠ BREAKING CHANGES

* **viewer:** check catalogue content at receiver boundaries ([#285](https://github.com/mokly-ai/mokly-cloud/issues/285))
* **frame:** extract @mokly/frame and @mokly/model from the viewer ([#286](https://github.com/mokly-ai/mokly-cloud/issues/286))
* **viewer:** the in-frame script, its message channel, its wire version, and its page markers are renamed: /mokly-viewer/client/inspector.js becomes /mokly-viewer/client/frame-probe.js, the channel mokly-inspector becomes mokly-frame-probe with wire version 3, and the page markers become template[data-mokly-frame-probe] and data-mokly-frame-probe-link. A page published before this release and a viewer of this release reject each other, so publish each hosted catalogue again with this release.

### Features

* **frame:** extract @mokly/frame and @mokly/model from the viewer ([#286](https://github.com/mokly-ai/mokly-cloud/issues/286)) ([7058b0d](https://github.com/mokly-ai/mokly-cloud/commit/7058b0dde3252d0e982a47e030ebc0238c94f3d8))
* **html:** name warning sources and point prop errors at source ([6508b95](https://github.com/mokly-ai/mokly-cloud/commit/6508b9505e64eda3e7460a2b3c344f6258c086b5))
* **viewer:** check catalogue content at receiver boundaries ([#285](https://github.com/mokly-ai/mokly-cloud/issues/285)) ([b219642](https://github.com/mokly-ai/mokly-cloud/commit/b2196424d384ee9d0313fcafeda4608cca7900f7))


### Bug Fixes

* **cli:** exit watched Serve when its terminal closes ([#287](https://github.com/mokly-ai/mokly-cloud/issues/287)) ([a051315](https://github.com/mokly-ai/mokly-cloud/commit/a051315224d83e16b935706859d13dc9c68f3ed5))
* **compare:** hint every scripts-off base failure and skip pnpm prompts ([7d0682a](https://github.com/mokly-ai/mokly-cloud/commit/7d0682af43baf4ab2dfa5c4e31537aeddcdfb893))
* **css:** finish the approved CSS Modules scanner follow-ups ([9e57d86](https://github.com/mokly-ai/mokly-cloud/commit/9e57d8610b1996415a1415c44dab26efac4d8bbc))
* **deps:** update pulldown-cmark to 0.13.6 ([#282](https://github.com/mokly-ai/mokly-cloud/issues/282)) ([0e3c8e8](https://github.com/mokly-ai/mokly-cloud/commit/0e3c8e81a0d0f7d6772ec8f3474d78d46d96028b))
* keep the publish token out of output, viewer URLs, and sidecars ([e09bb3b](https://github.com/mokly-ai/mokly-cloud/commit/e09bb3ba6e46abdbba836227a2a149cc838f8b9a))
* **large:** restart the build deadline on each output line ([c7e7d9b](https://github.com/mokly-ai/mokly-cloud/commit/c7e7d9b88efc84152eb33539ed8ed7ca2ad2bb93))
* plain Windows paths, cache check form, base link names, test Git ([db48e47](https://github.com/mokly-ai/mokly-cloud/commit/db48e47386f125c229f30810ef23c0965919818b))
* **platform:** stop escaped script process trees on Unix ([1ac39fa](https://github.com/mokly-ai/mokly-cloud/commit/1ac39faf11f8ea8ba2c16db02aae3406af3518ba))
* **release:** build model before the frame registration archive ([7058b0d](https://github.com/mokly-ai/mokly-cloud/commit/7058b0dde3252d0e982a47e030ebc0238c94f3d8))
* **render:** key environments without the checkout folder ([3378cb3](https://github.com/mokly-ai/mokly-cloud/commit/3378cb3ba3cf49785d6317c5b85541375380f343))
* **viewer:** send same-origin cookies from the standalone shell ([#289](https://github.com/mokly-ai/mokly-cloud/issues/289)) ([b1c6d6b](https://github.com/mokly-ai/mokly-cloud/commit/b1c6d6be46ebe760a3533fec741015d511a284ff))
* **watch:** recover lost macOS and Windows events ([5529023](https://github.com/mokly-ai/mokly-cloud/commit/5529023c365c927ca44ce71499435e2c82b21e13))


### Performance Improvements

* **compare:** keep compact owned proof candidates ([6e02b32](https://github.com/mokly-ai/mokly-cloud/commit/6e02b32ddb88f3db6bf0ae1b9da44cba2a11e038))
* **serve:** share one verified copy among concurrent asset requests ([d148edc](https://github.com/mokly-ai/mokly-cloud/commit/d148edc50d21bb9eed756751f5b3429aba5e36be))
* **sidecar:** retain the last released compiled recipes ([2ca5774](https://github.com/mokly-ai/mokly-cloud/commit/2ca5774254aa30e9dfe33edee679fd0eae1abf57))


### Code Refactoring

* **viewer:** split the in-frame runtime into a core and a wrapper ([7058b0d](https://github.com/mokly-ai/mokly-cloud/commit/7058b0dde3252d0e982a47e030ebc0238c94f3d8))

## 0.18.0 (2026-11-01)


### ⚠ BREAKING CHANGES

* The catalogue index is version 9 and the entry detail is version 4. Each index record lists `detailId`. Each detail carries `detailId` and no `deploymentId`, and a removed detail no longer carries `generation`. Static builds write `mokly-viewer/deployment.json`. `@mokly/viewer` exports `EntryDetailV4` instead of `EntryDetailV3`. `readCatalogueIndex` reads version 9 only, and `readEntryDetail` reads version 4 only. Rebuild and republish every catalogue with the matching viewer. Mokly Cloud must accept index version 9.

### Features

* **cli:** show comparison steps while Changes loads ([#248](https://github.com/mokly-ai/mokly-cloud/issues/248)) ([afc9f58](https://github.com/mokly-ai/mokly-cloud/commit/afc9f58d20f3312cc9d73ceae55e270ed46dfe08))
* **dev:** install and build before npm run dev serves ([#250](https://github.com/mokly-ai/mokly-cloud/issues/250)) ([e9c2022](https://github.com/mokly-ai/mokly-cloud/commit/e9c20225af1b203bea236d29869c48f8c103668b))
* give entry details content ids and add a deployment file ([#224](https://github.com/mokly-ai/mokly-cloud/issues/224)) ([f93afce](https://github.com/mokly-ai/mokly-cloud/commit/f93afceaa1d94de3526c4825cc11708c951678ba))
* **ui:** move the controls to @mokly/ui, 2 of 5 ([#251](https://github.com/mokly-ai/mokly-cloud/issues/251)) ([7edabc3](https://github.com/mokly-ai/mokly-cloud/commit/7edabc306d6983c43824e1425782215e44e0d7f0))
* **ui:** move the inspector to @mokly/ui, 3 of 5 ([#253](https://github.com/mokly-ai/mokly-cloud/issues/253)) ([9f68de1](https://github.com/mokly-ai/mokly-cloud/commit/9f68de1695320adfec9ef5b112cd7865f313b283))
* **ui:** move the layout and theme to @mokly/ui, 5 of 5 ([#255](https://github.com/mokly-ai/mokly-cloud/issues/255)) ([8eb2b9a](https://github.com/mokly-ai/mokly-cloud/commit/8eb2b9a0ffc5fd49e15f996e7277fa4237ad46d5))
* **ui:** move the preview views to @mokly/ui, 4 of 5 ([#254](https://github.com/mokly-ai/mokly-cloud/issues/254)) ([8c2bbff](https://github.com/mokly-ai/mokly-cloud/commit/8c2bbff2c146a2f77f469668e342da127e3e0397))
* **ui:** move the shell chrome to @mokly/ui, 1 of 5 ([#249](https://github.com/mokly-ai/mokly-cloud/issues/249)) ([14c6f9e](https://github.com/mokly-ai/mokly-cloud/commit/14c6f9ec4c6a328bd90a5cc06481ebf45e409fd9))


### Bug Fixes

* **deps:** select patched minimatch for lint and release tools ([21c8663](https://github.com/mokly-ai/mokly-cloud/commit/21c86638f7719fa799eec11e3f39215c8ce98552))
* **graph:** carry unchanged public closures across replacements ([#244](https://github.com/mokly-ai/mokly-cloud/issues/244)) ([bb33139](https://github.com/mokly-ai/mokly-cloud/commit/bb33139552da58a3f69c52c418322821ceb9536a))


### Performance Improvements

* **render:** reuse stylesheet bundles with shared module evidence ([#242](https://github.com/mokly-ai/mokly-cloud/issues/242)) ([ee7d8ea](https://github.com/mokly-ai/mokly-cloud/commit/ee7d8ea739bd103aacd001f8e75e5aa144929348))

## 0.17.0 (2026-10-29)


### ⚠ BREAKING CHANGES

* keep a component's usage lists in its parent detail ([#223](https://github.com/mokly-ai/mokly-cloud/issues/223))
* catalogue index v8 and upload envelope v3. Viewers, hosts, and receivers that read index v7, review.json, or envelope v2 must upgrade. Mokly Cloud adopts the change in its own repository after the release.

### Features

* **html:** share one HTML driver between checks and trees ([#239](https://github.com/mokly-ai/mokly-cloud/issues/239)) ([02eec93](https://github.com/mokly-ai/mokly-cloud/commit/02eec9371e2cf46ef0dd075cb246b80e3826c9c9))
* keep a component's usage lists in its parent detail ([#223](https://github.com/mokly-ai/mokly-cloud/issues/223)) ([0a1d351](https://github.com/mokly-ai/mokly-cloud/commit/0a1d351dfae463893117f8a6e433ef01e36fe41b))
* **publish:** send gzip Blob bodies when the receiver lists gzip ([#221](https://github.com/mokly-ai/mokly-cloud/issues/221)) ([2dd2937](https://github.com/mokly-ai/mokly-cloud/commit/2dd2937f22b1671123a62cd51e2a11a536617b03))
* remove review.json; compare from the index and entry details ([#217](https://github.com/mokly-ai/mokly-cloud/issues/217)) ([c65aaef](https://github.com/mokly-ai/mokly-cloud/commit/c65aaef6b533cb4a004401f9593169d60b6d92bf))
* **ui:** add the @mokly/ui shared UI package ([#243](https://github.com/mokly-ai/mokly-cloud/issues/243)) ([e4c6d2c](https://github.com/mokly-ai/mokly-cloud/commit/e4c6d2c850fd26dd10392d061c6c9c2ae5d2af25))
* warn on stylesheet renderer seeds and align the docs ([#218](https://github.com/mokly-ai/mokly-cloud/issues/218)) ([89c12ef](https://github.com/mokly-ai/mokly-cloud/commit/89c12ef1726bd29cd5e8c029e83bbe58dba7e3de))


### Bug Fixes

* **config:** give config-relative paths one normalized form ([#240](https://github.com/mokly-ai/mokly-cloud/issues/240)) ([843ac8b](https://github.com/mokly-ai/mokly-cloud/commit/843ac8bf0ec2b1a91fa21b57231591d96e6844cd))
* **css:** align CSS Modules scanners with cssparser (user item 111 C) ([#241](https://github.com/mokly-ai/mokly-cloud/issues/241)) ([c9d402c](https://github.com/mokly-ai/mokly-cloud/commit/c9d402cdfa5f0c8301be67e8d46868854164a9f6))
* **deps:** update pulldown-cmark to 0.13.5 ([#230](https://github.com/mokly-ai/mokly-cloud/issues/230)) ([9f78200](https://github.com/mokly-ai/mokly-cloud/commit/9f78200e3f85ce000cac34769bd0d317dfd43731))
* **git:** read unreadable extraction files through Git ([#237](https://github.com/mokly-ai/mokly-cloud/issues/237)) ([3ea78c0](https://github.com/mokly-ai/mokly-cloud/commit/3ea78c0b4cc55051668fd75afb3b40f6927bec6c))
* **graph:** key unattributed definitions and unnamed previews exactly ([#235](https://github.com/mokly-ai/mokly-cloud/issues/235)) ([c92c1a7](https://github.com/mokly-ai/mokly-cloud/commit/c92c1a7f7787bffd18c3598b7f439b3243daf012))
* **graph:** report closure warnings in Serve and previews (finding 1) ([89c12ef](https://github.com/mokly-ai/mokly-cloud/commit/89c12ef1726bd29cd5e8c029e83bbe58dba7e3de))
* **postcss:** keep the paths of hook-supplied modules ([#238](https://github.com/mokly-ai/mokly-cloud/issues/238)) ([10dd5a0](https://github.com/mokly-ai/mokly-cloud/commit/10dd5a01a88c0b47f18ee16ba2587f2dc439bcf6))
* **verification:** name the right command in two errors (finding 5) ([89c12ef](https://github.com/mokly-ai/mokly-cloud/commit/89c12ef1726bd29cd5e8c029e83bbe58dba7e3de))


### Performance Improvements

* **build:** capture head documents once during the build check ([#220](https://github.com/mokly-ai/mokly-cloud/issues/220)) ([a9dd1e8](https://github.com/mokly-ai/mokly-cloud/commit/a9dd1e81562c4acaacec4a512967c38d1db80de3))
* **compare:** read base files from the leased extraction ([#236](https://github.com/mokly-ai/mokly-cloud/issues/236)) ([aab537b](https://github.com/mokly-ai/mokly-cloud/commit/aab537bdf0aca61eb731d258c2f54c51bda0e316))
* **git:** convert base batches in one Git process, time the extraction ([#229](https://github.com/mokly-ai/mokly-cloud/issues/229)) ([d4c6f6a](https://github.com/mokly-ai/mokly-cloud/commit/d4c6f6a825dc73af66e8df524d67e7f6d876a547))
* **graph:** bundle stylesheet roots in parallel ([#228](https://github.com/mokly-ai/mokly-cloud/issues/228)) ([c83becc](https://github.com/mokly-ai/mokly-cloud/commit/c83beccfcfbc36a503c681a2a59c9a08f0596b74))
* per-entry render keys and cross-side render reuse ([#227](https://github.com/mokly-ai/mokly-cloud/issues/227)) ([9ce7585](https://github.com/mokly-ai/mokly-cloud/commit/9ce7585394f36c01aa54cd2a274f2d46fd672d6b))
* **serve:** render the background pass in bounded batches ([#225](https://github.com/mokly-ai/mokly-cloud/issues/225)) ([9c56286](https://github.com/mokly-ai/mokly-cloud/commit/9c56286d1bb89096f24392ba7a3c955cbf816f3c))
* **serve:** smaller cache charges, cache counts, covered-root recheck ([#222](https://github.com/mokly-ai/mokly-cloud/issues/222)) ([140bb0e](https://github.com/mokly-ai/mokly-cloud/commit/140bb0ef8fbfa3d048303b70588d2a8c5cfd86a4))
* **sidecar:** resolve bundle imports natively and plan a second compile ([#226](https://github.com/mokly-ai/mokly-cloud/issues/226)) ([3192b19](https://github.com/mokly-ai/mokly-cloud/commit/3192b19b9060f0905d9f573784bce787b4f3707c))

## 0.16.1 (2026-10-26)


### Bug Fixes

* **release:** verify native packages of other platforms ([#207](https://github.com/mokly-ai/mokly-cloud/issues/207)) ([66e1ba6](https://github.com/mokly-ai/mokly-cloud/commit/66e1ba6afa936d01689a33fd6f1e2d69f983eb47))

## 0.16.0 (2026-10-25)


### ⚠ BREAKING CHANGES

* The `mokly` CLI is a native Rust binary. `@mokly/mokly` selects it from the matching `@mokly/native-{target}` package for Linux x64 or ARM64 with glibc 2.28 or newer, macOS 11.0 or newer on x64 or ARM64, or Windows x64. There is no JavaScript CLI fallback, so keep optional dependencies enabled during installation. Mokly supports Node 22.15.0 and later 22.x releases, and Node 24.0.0 and later except 24.14 through 24.18. Node 23 is not supported. The [upgrade guide](docs/guides/start/upgrade.md) gives all upgrade steps.
* Use `serve` to browse with watch enabled by default. Use `build` to validate, render every view, and write a static site. Use `publish` to build a private site and upload it. `check`, `export`, and `review` are removed. Run `mokly build --strict --out {temporary-directory}` to validate, and replace `export --out` with `build --out`. `build --watch` and `serve --build` are removed. Use `serve` for development.
* The configuration is the data-only file `mokly.config.json`, and `--config` names another JSON file. TypeScript and JavaScript configuration, `defineConfig`, `componentStylesheets`, `ModuleResolutionConfig`, `ReviewConfig`, `StylesheetRule`, `WatchAction`, `WatchConfig`, and `WatchRule` are removed. Paths resolve from the configuration file. `$componentStylesheets` is the only stylesheet token. Brace alternatives such as `{a,b}` replace extglob matches. Use the shipped `config.schema.json` for editor checks.
* No command writes generated output into the repository. Remove committed `mokly-generated/` output and `.mokly-cache`. `build` writes `mokly-static/` by default, and Git must ignore it. Comparisons render both sides from sources with the installed Mokly version, and a base whose sources fail current validation makes Changes unavailable. `serve`, `build`, and `publish` accept `--base`. There is no committed baseline. Use `movedFrom` to identify an entry that moved with content changes.
* Every screen and component has its own props and optional variants. `defineScreen` and `defineComponent` use `render(props, context)`. Each export contributes one definition, so array exports fail. A Storybook file contributes one component, with its stories as variants. `argTypes` gives control hints only. `definePage` returns one complete document. Prop schemas use a strict JSON Schema 2020-12 profile with closed objects. `ComponentEntryDefinition`, `ComponentProps`, `ComponentRenderContext`, `ComponentVariant`, `ComponentVariantDefinition`, `RegisteredComponent`, and `RegistryDefinition` are removed.
* `@mokly/viewer/server`, `@mokly/viewer/runtime`, `renderViewer`, shell hydration, and embedded bootstrap data are removed. `MoklyViewer` takes `index` and `detail` sources, and `readCatalogueIndex` and `readEntryDetail` replace `readCatalogue`. Catalogues use index v7 and entry detail v2, review results v8, change snapshots v4, and the live descriptor v3, and each reader accepts one version. `@mokly/viewer/data` exports only the path functions, the directory names, the path and link grammar, and the prop schema validators. Import `ColorScheme`, `Viewport`, `MoklyVersionError`, `resolveInstance`, and `InstanceResolution` from `@mokly/viewer`. The viewer now shares the CLI version. Rebuild every published catalogue. Mokly Cloud resets and republishes with the matching viewer, and the upload exchange stays v1.

### Features

* author screens and components as HTML with YAML front matter ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* read the configuration from mokly.config.json ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* rebuild the Mokly backend as a Rust core ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* render comparisons from sources without generated output ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* render the Browse shell in the browser from catalogue index v7 ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* replace check, export, and review with serve, build, and publish ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* use one props and variants model for every entry kind ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))


### Bug Fixes

* **deps:** resolve dependency audit findings ([#200](https://github.com/mokly-ai/mokly-cloud/issues/200)) ([12681c8](https://github.com/mokly-ai/mokly-cloud/commit/12681c8ba03061f457bdb58952edf1bec16d9828))

### Upgrade Notes

#### First Rust Core Release

The first Rust core release is a breaking 0.x minor release. Install `@mokly/mokly`; npm
selects its matching viewer and native dependencies. Rebuild all
published catalogues. No compatibility reader or converter exists for older
configuration, authoring modules, generated output, or caches.

##### Commands And Configuration

- Use `serve` to browse with watch enabled by default. Use `build` to validate,
  render every view, and write a static site. `publish` builds a private site
  and uploads it. `check`, `export`, and `review` are absent. For validation,
  run `mokly build --strict --out {temporary-directory}`. Replace
  `export --out` with `build --out`. `build --watch` and `serve --build` are
  absent; use watched Serve for development.
- Configuration is data-only `mokly.config.json`. `--config` names another JSON
  file. TypeScript and JavaScript configuration and `defineConfig` are absent.
  Use the shipped `config.schema.json` for editor checks. Filesystem paths are
  relative to the configuration file. `$componentStylesheets` is the only
  stylesheet token. Replace the `componentStylesheets` JavaScript export
  with this token in the JSON stylesheet list. `WatchConfig` and `ReviewConfig`
  are removed configuration types.
  Replace extglob stylesheet matches such as `@(a|b)` with brace alternatives
  such as `{a,b}`. Unsupported extglob matchers emit a `stylesheet-extglob`
  configuration warning that names the pattern and suggests brace alternatives.
  `--strict` fails on this warning under the normal build-warning policy.
  Replace flat generated-filename matches with entry routes such as
  `product/**/index.html`. Local stylesheet paths resolve from the JSON file.
  Remove `.css: "text"` loader overrides. Import CSS normally so the core
  delivers its stylesheet and referenced assets.
- Do not commit generated output. `build` defaults to `mokly-static/`, which
  must be ignored by Git. Remove committed `mokly-generated/` output and
  `.mokly-cache`. Serve and comparisons render in memory. Base extraction and
  dependency caches use the operating system's cache directory.
- `serve`, `build`, and `publish` accept `--base`. `build` and `publish` accept
  `--no-changes`. Publish has no `--out`; it names its private build directory
  before building and keeps it after a failed upload. Publish requires a clean,
  committed checkout. Static output requires an empty directory or its valid
  ownership marker.
- `build` fingerprints only what the build uses: the configuration, root
  membership, inventoried sources, and the files that rendering reaches. An
  edit to an unrelated repository file does not stop a build. Some edits made
  while a build runs are not detected. These are edits to JavaScript modules
  that Mokly bundles from `node_modules`, to files under `node_modules` that a
  PostCSS plugin reports, to `.gitignore` or the Git index, to ancestor
  `tsconfig.json` files, to ancestor `package.json` files that PostCSS module
  resolution does not name, to missing resolution candidates, to the file list
  of a directory that a PostCSS plugin reports, to files that a PostCSS plugin
  reads without reporting them, and to files that render callbacks read
  without an import. These include an installed stylesheet that a PostCSS
  plugin inlines. Edits to installed stylesheets that Mokly resolves itself,
  their `url()` assets, the `package.json` files that this resolution reads,
  PostCSS plugin modules, and the package manifests that PostCSS module
  resolution names stop the build. A PostCSS plugin can also read a file that
  it reports in a way that Mokly cannot observe, such as through a native
  addon. For a reported repository file outside `node_modules`, Mokly records
  its digest after the read and does not detect an edit between the two. Such
  output is consistent but stale. Build again after such an edit. `publish`
  checks the repository status again before upload and rejects an edit to any
  file that Git does not ignore.

##### Platforms And JavaScript

The npm shim selects one version-matched Rust binary. Supported targets are
Linux x64 and ARM64 with glibc 2.28 or newer, macOS 11.0 or newer on x64 and
ARM64, and Windows x64 with MSVC. The binary uses the supported Node runtime's OS floor. Windows
links its C runtime statically and needs no separate Visual C++ runtime.
There is no JavaScript CLI fallback. Keep optional dependencies enabled during
installation. Mokly supports Node `>=22.15.0 <23.0.0 || >=24.0.0 <24.14.0 || >=24.19.0`; the shim rejects
unsupported versions before binary lookup.

HTML-only catalogues need no JavaScript sidecar. React and Storybook authoring,
page callbacks, and consumer PostCSS start sidecars as needed. React and React
DOM come from the consumer. The sidecar bundles JavaScript; the Rust core owns
CSS Modules, document assembly, caching, and invalidation.

##### Authoring And Comparison

HTML screens and components use leading YAML front matter. Their bodies share
`{{name}}`, `$name`, `mokly-if`, and `mokly-viewport`. Components can declare
slots. Complete HTML pages and YAML use cases need no JavaScript.

Every screen and component has its own props and optional variants. A variant
replaces top-level prop keys. `defineScreen` and `defineComponent` use
`render(props, context)`, with `context` containing `viewport` and `colorScheme`.
Each export contributes one definition; array exports fail. A Storybook file
contributes one component, with its stories as variants and their args as props.
`argTypes` supplies control hints and does not define validation. `definePage`
returns one complete synchronous document.

Replace uses of a registration's `.entries` with its definition. Update code
that indexes exported arrays or reads `id`, `navPath`, or `variantOf` from
renderer input. Keep instance names separate from entry paths: `moklyInstance`
uses lowercase kebab-case and cannot contain path separators.

Renderer modules return a React node or `{ node, resources }`. Their input
has `props` and an entry address with `kind`, `path`, and `title`. The core
assembles the document and stylesheet links. Put theme attributes and `lang`
on the renderer's wrapper element.
Update CSS selectors that depend on consumer attributes on `html` or `body`.
Pass caller-specific values, such as a palette, through declared component
props. Each component render establishes its own providers; arbitrary caller
React context does not cross that boundary.

Prop schemas use the strict JSON Schema 2020-12 profile. Object schemas must
be closed with `additionalProperties: false`. Defaults, references, and
unsupported keywords fail. The schema can be inferred where the entry contract
permits it. Non-data values are excluded with a warning. See
[entry props](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-entry-props.md).
Supply valid parent props as well as variant props. Move saved React slot
content into each variant's `slots` field. At registered instance boundaries,
omit absent optional data keys instead of passing `undefined`, including
inside nested objects. Keep generic input helpers aligned with the public
schema-inference types and check them against the installed declarations.
Keep catalogue fixture data in the consumer source tree instead of importing
internal fixture files from the installed CLI package.

Comparisons render both sides from sources with the installed Mokly version.
A base whose sources fail current validation makes Changes unavailable with
those diagnostics. Base JavaScript reuses identical-lockfile dependencies,
installs a differing lockfile into the bounded cache with lifecycle scripts
disabled, or warns and uses working-tree dependencies if installation fails.
There is no committed baseline output. Entry paths derive from files; use
`movedFrom` to identify an entry moved with content changes.

Tree comparison removes ignored regions and head styles before materiality
checks. Changed CSS contributes rule evidence through selector matching.
Source dependency declarations do not determine Changes. Instance and slot
markers remain in delivered documents for inspection. Ignore and logical-link
markers are consumed during composition.

Component parents render their own views from their props. Static Changes
captures both sides of pages and Markdown documents and their resources.
Configured CSS uses `styles/{repository-relative stylesheet path}` under
`static/mokly-generated/`; referenced authored files use their repository
paths under `static/`. Base snapshots include the same generated delivery
roots as current output.
Rewrite authored relative URLs so they resolve from the document route to
`static/{repository path}`.

Schema, control, and declared-slot metadata changes list the component parent.
Variants keep independent metadata, props, and supplied-slot changes. A shared
schema edit alone does not add one Changes row per variant.

Caller-owned component props remain material when the rendered HTML is equal.
Review records keep every applicable reason, including both `inputs` and
`material`. The view's `ignoredIds` lists every paired region used for
equality, including equal regions in unchanged views.
React-generated accessibility IDs can change after structural edits. Those
attribute changes can supply actual-instance implementation evidence even
when the component's saved views stay unchanged.

CSS evidence names delivered resource routes. Unowned head-style edits use
per-rule records at the containing public document route. A removed view keeps
matched and conservative rule records from its available before-side tree.
Missing entries use their `added` or `removed` reason; `material` describes a
paired view's canonical-form change.

A use case has no views, so its review aggregate stays `unchanged` while
its screen reasons independently include it in Changes.

Affected-consumer chains start inside that consumer. They omit its own
instance and outer ancestors; each context keeps its side and variant address.

##### Viewer And Wire Formats

The Browse shell renders in the browser. Serve and static builds deliver the
same shell stub, catalogue index v7, and entry detail v2. Review results use v8,
change snapshots use v4, and the live descriptor uses v3. Readers accept one
version only. The [format inventory](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-format-versions.md) owns all numbers.

Use the viewer's root, `./browser`, `./data`, and `./styles.css` entries. The
`./server` and `./runtime` entries, `renderViewer`, shell hydration, and embedded
bootstrap data are absent. `./data` exports only the path functions, the
directory names, the path and link grammar, and the prop schema validators. `MoklyViewer` takes index and detail sources.
`readCatalogueIndex` and `readEntryDetail` read those boundaries.
`resolveInstance` and `InstanceResolution` are available only from
`@mokly/viewer`; remove imports of them from `@mokly/mokly`. The index has
one revision and a document key per document; updates refresh affected frames
without reloading the page. Serve sends no cross-origin response headers.

Mokly Cloud must reset and republish its catalogue with the matching viewer and
receiver. The Plan, Blob, Complete upload exchange remains v1; its validation
rules and content-delta behavior do not change.

##### Deep Trees And Scale Tools

HTML trees use explicit work stacks for composition, repair, serialization,
cloning, equality, and destruction. They need no enlarged thread stack.
`plaintext` has no synthetic closing tag. Its parsed tree is the stable
browser repair of the serialized payload, including formatting clones and
foster-parented content. Initial newlines in `pre`, `textarea`, and `listing`
survive repeated parsing.

The opt-in large fixture has native HTML and React variants. Component parent
views and Markdown documents give 5,850 documents across 1,620 routes. Generated
output is ignored. One Markdown document per area exercises Markdown rendering
in both colour schemes. The harness uses the Rust CLI and records build, Serve,
Changes, and watch measurements. Workspace reuse and isolated installs are
distinct modes. The opt-in benchmark enforces the
[approved release startup budgets](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-timings.md#budgets).
Automated correctness tests have no wall-clock assertions.

#### Rust Rebuild

The first Rust core release is a breaking 0.x minor release. The
[complete upgrade note](#first-rust-core-release)
covers native targets, removed commands, JSON configuration, HTML authoring,
source comparisons, caches, formats, and the required Mokly Cloud reset.

JSON configuration removes `defineConfig`, `componentStylesheets`,
`ModuleResolutionConfig`, `ReviewConfig`, `StylesheetRule`, `WatchAction`,
`WatchConfig`, and `WatchRule`.
The unified authoring model removes `ComponentEntryDefinition`,
`ComponentProps`, `ComponentRenderContext`, `ComponentVariant`,
`ComponentVariantDefinition`, `RegisteredComponent`, and `RegistryDefinition`.
The CLI also stops exporting `ComponentInstanceRecord`, `ComponentPropsData`,
`ComponentResourceOwnership`, `ComponentSourceLocation`,
`ComponentStyleOwnership`, `PropPrimitive`, and `PropValue`. Use the current
entry props and viewer records. Import `resolveInstance` and
`InstanceResolution` only from `@mokly/viewer`.

#### Viewer Delivery

The Browse shell renders only in the browser, from the catalogue index v7 and
one entry detail v2 per entry under the
[shell delivery contract](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-shell-delivery.md). `@mokly/viewer/server`
and `@mokly/viewer/runtime` are removed, and `@mokly/viewer/browser` mounts
the standalone shell without `hydrateMoklyShell`. `MoklyViewer` takes an
`index` source and a `detail` source and has no `viewerId`. `readCatalogueIndex`
and `readEntryDetail` replace `readCatalogue`; `IndexSource`, `DetailSource`
and `DetailResult` replace `CatalogueSource` and `CatalogueFetcher`. Prop
schemas follow the JSON Schema profile of the
[entry props contract](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-entry-props.md): `PropSchema` and
`validatePropSchema` replace `ObjectPropSchema`, `DataPropSchema`,
`DataPropField`, `InferProp` and `ControlFor`. `@mokly/viewer/data` no longer
exports `parseStaticDelivery`, `StaticDelivery`, `StaticDeliveryParseResult`
or `RenderCapability`; the standalone shell reads the live descriptor v3.

#### Viewer Data

`@mokly/viewer/data` exports only the path functions, the directory names, the
path and link grammar, and the prop schema validators that the
[viewer contract](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-viewer.md) lists. Review result v8 replaces the review
v7 and manifest types, so the entry no longer exports them or their readers and
helpers. Import `ColorScheme`, `Viewport`, and `MoklyVersionError` from
`@mokly/viewer`. The entry also stops exporting `AffectedConsumer`,
`AffectedUsageEvidence`, `ArtifactView`, `CatalogueHierarchy`, `ChangedEntry`,
`ComponentControl`, `ComponentControlLabel`, `ComponentRenderError`,
`ComponentRenderRequest`, `ComponentRenderSuccess`, `ComponentReview`,
`ComponentUsageContext`, `ComponentValidationError`, `ComponentVariantReview`,
`DataBudget`, `DependencyReason`, `EntryChangeReason`, `ExcludedResource`,
`GeneratedComponentView`, `HierarchyEntry`, `HierarchyFolder`, `HierarchyNode`,
`HistoricalManifest`, `HistoricalManifestEntry`, `HistoricalManifestPage`,
`HistoricalManifestScreen`, `HistoricalManifestUseCase`,
`HistoricalSnapshotSource`, `HtmlSourceLocation`, `LogicalTarget`, `Manifest`,
`ManifestDocument`, `ManifestEntry`, `ManifestEntryBase`, `ManifestFolder`,
`ManifestPage`, `ManifestScreen`, `ManifestV10`, `RemovedPagePreview`,
`RemovedPagePreviewArtifact`, `ReservedAttributeName`,
`ReservedAttributeOccurrence`, `ResolvedCatalogueEntry`, `ReviewArtifact`,
`ReviewArtifactContent`, `ReviewEntryAddress`, `ReviewResult`,
`ReviewResultV7`, `ReviewState`, `ReviewVariantAddress`,
`ScreenResourceEvidence`, `ScreenReview`, `ScreenReviewV7`, `VIEWPORTS`,
`ViewResourceEvidence`, `ViewReview`, `affectedConsumerOrderKey`,
`analyzeHierarchy`, `canonicalJson`, `catalogueComponentVariants`,
`compareNavigationNodes`, `comparisonGeneration`, `comparisonPath`, `counter`,
`currentCatalogueEntries`, `decodeProps`, `decodeValue`,
`duplicateReservedAttributeName`, `effectiveColorSchemes`, `encodeProps`,
`encodeUrlPath`, `exactKeys`, `firstPathCaseCollision`, `fragmentViews`,
`generatedViews`, `historicalSnapshotId`, `instanceKey`, `invalidData`,
`isHistoricalSnapshotId`, `isKebabCase`, `isManifestComponentVariant`,
`isPortableUrlPath`, `isSafeCatalogueRoute`, `isSafeRepositoryPath`,
`isStylesheetPath`, `lexical`, `logicalMarker`, `parseBrowsingTarget`,
`parseLogicalMarker`, `parseLogicalTarget`, `parseRemovedPagePreview`,
`parseReviewResult`, `plainKeys`, `projectTree`, `readControls`, `readInstance`,
`readProps`, `readRange`, `readSchema`, `readSlot`, `relatedDoc`,
`renderStatus`, `repositoryPath`, `requireEqual`,
`reservedAttributesInStartTag`, `resolveCatalogueEntry`,
`resolveCatalogueSelection`, `resolveLinkPath`, `reviewInvalid`,
`reviewMaterialKey`, `serializeBrowsingTarget`, `slotKey`, `sortedStrings`,
`validateComponentSource`, `validateComponentViewRecord`,
`validateComponentViews`, `validateControlledValues`, `validateControls`, and
`validateResourcePath`. These have no public replacement.

The entry also removes `CssPageEvidence`, `CssRuleAttribution`,
`DependencyAnalysis`, `InsertedComponentStylesheet`, `PageResourceEvidence`,
`ResourceEvidence`, `cssAnalysis`, and `mergeCssAnalysis`.

## 0.15.0 (2026-10-12)


### ⚠ BREAKING CHANGES

* Entry `dependencies`, component `ownedDependencies` and `review.sharedImpact` have no effect. Mokly warns and ignores them, and a `--strict` command fails on these warnings. Delete them, and declare component CSS with the component's `stylesheets` field.
* Generated output uses manifest v10, catalogue read model v6 and review result v7. Rebuild and commit `mokly-generated/` output that 0.14.0 or earlier wrote, and regenerate exports. A comparison base that 0.14.0 or earlier built shows Changes as unavailable until the base includes this version. Hosts that embed the viewer need `@mokly/viewer` 0.6.0 to read catalogues from this release.
* Rename `ManifestV9`, `ReviewResultV6` and `ScreenReviewV6` to `ManifestV10`, `ReviewResultV7` and `ScreenReviewV7`. `MoklyVersionError.boundary` can now be `"review"`.

### Features

* classify each changed CSS rule by the elements that it matches ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* declare component CSS with the `stylesheets` field ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* move generated output to manifest v10, catalogue read model v6 and review result v7 ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* remove source-path evidence inputs ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* rename the versioned manifest and review types ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* **xtask:** run the remote gate from a pushed base commit ([#193](https://github.com/mokly-ai/mokly-cloud/issues/193)) ([d9f2148](https://github.com/mokly-ai/mokly-cloud/commit/d9f2148332f53eee5bc991a2db39a32792d1b25e))


### Bug Fixes

* ignore foreign links, keep snapshot forms, remove wording tests ([#191](https://github.com/mokly-ai/mokly-cloud/issues/191)) ([c66daeb](https://github.com/mokly-ai/mokly-cloud/commit/c66daeb58d3b3e822dfd0482a587a8f3a8e58218))
* **release:** repair release evidence and manual complete retries ([#183](https://github.com/mokly-ai/mokly-cloud/issues/183)) ([a0e1219](https://github.com/mokly-ai/mokly-cloud/commit/a0e1219c0541618e882f563f8f73b13bb00e7fa3))
* **server:** keep authored files readable across reloads and restarts ([#185](https://github.com/mokly-ai/mokly-cloud/issues/185)) ([a90badb](https://github.com/mokly-ai/mokly-cloud/commit/a90badb6a79c05a20fb938e894232e0b5b946b30))
* **xtask:** warn on stuck boxes after suites ([#181](https://github.com/mokly-ai/mokly-cloud/issues/181)) ([1086732](https://github.com/mokly-ai/mokly-cloud/commit/1086732a634f0fa42837f45dd290745d114f9701))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @mokly/viewer bumped from 0.5.0 to 0.6.0

### Upgrade Notes

#### Generated Output And Manifest API

`MoklyConfig` no longer accepts `generatedOutput` or `publicExclude`.
`mockupsDir` names the authored catalogue root, and all generated files live in
its `mokly-generated/` child. Only Build, `build --watch` and `serve --build`
write that tree. Plain Serve, export and publish compile in memory. Check uses
Git-index tracking to choose its tracked or untracked validation boundary.
Remove the old options; no default-output mode replaces them.

Manifest v10 replaces the released manifest v9. `@mokly/viewer/data` no longer
exports the manifest types. The
[viewer data release note](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/npm-release-notes.md#breaking-viewer-data-release-note) lists them.
V10 still requires `assetClosure`, `generatedFiles` and `blobHashAlgorithm` in
addition to the identity-only entries and source inventory.
The combined shape requires root ranges and inserted-stylesheet provenance, and
removes source dependency declarations.
Only valid v10 baselines are read. npm 0.14.0 output (manifest v9, catalogue v5
and review v6) is earlier output.
Former manifest filenames no longer act as sentinels. Missing canonical output
uses normal absence and rebuild selection.
Rebuild committed `mokly-generated/` once with Build, commit it, and regenerate
exports. Do not hand-convert manifests.
An earlier base gives Changes unavailable with the existing message. Build,
Serve, export and publish succeed. Earlier outcomes are never cached.

#### Path Identity

The path identity upgrade removes `id`, `navPath`, `entries`, and `entriesDir`.
The removed nested authoring types include `NestedFolderInput` and `RootInput`.
Each entry has one path derived from its discovered exporting file. It adds Markdown
documents and move detection, renames Pages to Specs, and gives each entry a
generated directory. Consumers must adopt manifest v10, catalogue read model
v6, review result v7, disclosure storage v4, and `/view/<path>/` URLs.

Earlier formats, URLs, ids, disclosure keys, and configuration are not read or
translated. There is no compatibility reader, URL redirect, id mapping,
storage-key conversion, configuration fallback, or migration tool. Former
configuration fields fail as unknown fields, except the removed
`review.sharedImpact` input, which warns and has no effect. An earlier comparison base makes
Changes unavailable until it includes this version. Migration is manual;
regenerate the catalogue after changing authoring and update saved entry links.

Generated HTML has one plain notice, which proves no ownership. The complete
`mokly-generated/` tree belongs to Mokly; authored assets stay outside it.
Preview builds do not adopt `.mokly-preview-artifact` output. Preserve authored
files, delete an old export destination, and export again. Do not rename headers
or markers to claim ownership. Current export ownership uses schema 3.

This release also removes source-path evidence. Delete entry `dependencies`,
removed component `ownedDependencies` and `review.sharedImpact`. Current authoring
helpers warn once when these keys are present and ignore their values. Public
input types use `?: never` for removed authoring fields; explicit `undefined`
needs `exactOptionalPropertyTypes` for a type error. Strict commands count these
warnings before any output write or upload.
Declare separately authored component CSS with `stylesheets` and place it with
`componentStylesheets` when
needed. The shared public-file policy refuses symbolic links at every public path
component, including declared CSS and renderer links. Remove public stylesheet
aliases and use regular files. Only configured links anchor component CSS
placement. Reused renderer links
receive no inserted provenance. The renderer keeps its configured and generated
CSS list. Ordinary package edits finalize private full-link spans; no transformer
or transient token remains.

Changes uses rendered output, reachable resources, reviewable metadata and
component usage. All CSS delivery paths use the same changed-rule test: kept
own-page matches change a component; outside matches and unresolved rules give
the page a direct row. Source-only edits add no evidence. Details omit the
source dependency list. The combined current formats use new versions:
manifest v10 includes root ranges and `insertedStylesheets` with
`componentPaths`; catalogue v6 carries view/page `resourceEvidence`; review v7
carries `ruleKey`, `changedComponentPaths`, `pageSelectors` and `pageEvidence`.
Manifest dependency declarations, catalogue `details.dependencies`, review
`sharedImpact` and entry dependency lists are absent. Earlier shapes are not
read. Rebuild baselines and regenerate public exports. Former `mokabook-`
component and Review-ignore comments are ordinary content, with no translation.

Migrate authoring as follows:

- Replace `entries` and `entriesDir` with `roots`; omit it for the default
  `specs` root, or list `{ dir, files?, path?, transparent? }` objects.
- Remove `id` and `navPath` from every definition. Move each file to the
  directory that should be its folder, or declare `path`. Rename the file, or
  declare `slug`, when the leaf should differ from the file name; declare
  `slug: "index"` or name the file `index.mockup.tsx` for a folder's own page.
- Replace `defineRoot`, `folder`, nested `screen`, and nested `page` with
  directories and `defineFolder` records or `_folder.json` files for titles
  and order.
- Give every variant a `slug` instead of an `id`; `variantOf` is derived.
- Replace `useCaseIds` with `useCasePaths` and step `screenId` with
  `screenPath`, using complete or relative paths.
- Export definitions from any export, default or named; `mockups` is no
  longer required.
- Replace `mockLink("<id>")` and `to="<id>"` with a complete path, a relative
  path, or an imported definition. Raw `mock:<id>` becomes `mock:<path>`.
- Declare `movedFrom` on an entry whose path changed together with its
  content so Changes pairs it with its baseline.

Migrate the released `@mokly/viewer/data` exports as follows: `entryRoute`,
`viewRoute`, `viewHref`, `snapshotViewPath`, and `snapshotResourcePath` take a
path instead of `(kind, id)`; `snapshotPagePath` becomes
`snapshotDocumentPath(side, path, colorScheme)`; `pagePreviewMetadataPath`
becomes `previewMetadataPath(path)`; `documentRoute` is new; and
`unavailableViewHref` is removed because `viewHref` of an unknown path opens
the missing view. `parseViewHref` returns a path rather than a kind and id.
The released manifest and review result types, such as `ManifestV7` (0.13.0),
`ManifestV9` (0.14.0), `ReviewResultV6`, and `ScreenReviewV6`, have no public
replacement. The
[viewer data release note](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/npm-release-notes.md#breaking-viewer-data-release-note) lists their
0.15.0 successors, such as `ManifestV10` and `ReviewResultV7`, which the first
Rust core release removes. Replace
`isEntryId` and `isCatalogueId` with `isPathSegment` and `isEntryPath`;
`isWindowsDeviceName` is unchanged.

Migrate the released `@mokly/viewer` root types as follows: `CatalogueRecord`
and every node carry `path` instead of `id`, `useCasePaths` replaces
`useCaseIds`, `screenPath` replaces `screenId` in steps and in `InstanceRef`,
`CatalogueDocument` is a new record kind, `CatalogueReadModel.tree` is one
tree whose folder nodes carry `title` and optional `index`, removed entries
carry `folderTitles`, and paired entries carry `previousPath`. Viewer hosts
replace `ViewerSelection.screenId` and `ScreenNavigateEvent.screenId` with
`screenPath`.

The path identity change also removes the obsolete nested input types
`NestedFolderMarker`, `NestedPageInput`, and `NestedScreenInput` from the authoring
package, and `ViewHrefIdentity`, `navConflictKey`, `navPathKey`, and `validNavLabel`
from the viewer data package. The public replacement is the path model described
in [paths](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-paths.md) and [entry modules](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-entry-modules.md).

#### Boundary And Tooling

`parseStaticDelivery` returns `valid`, `unsupported-version` or `invalid`
results and never throws. Callers read the descriptor from a valid result's
`value`. Browser boundary readers throw `MoklyVersionError`; export keeps
`export-invalid`. `ViewerError.code` includes `version`, with optional
diagnostic `details` beside the existing product-facing `message`.

`MoklyVersionError.boundary` now also accepts `"review"`. The review reader
throws that error for numeric versions other than 7 before reading content.
Comparison requests preserve its code, boundary, received version and supported
version. Malformed current results keep a plain invalid-review error with one
`[mokly/review]` prefix. Comparison failures use the existing compatible-viewer
message, with version numbers only in diagnostic details. Embedded viewers emit
`onError` with code `"version"`; Current remains available without comparison panes.

The watch-writer change that was to move successful plain baseline notes and
the earlier-version notice to stdout is frozen with the TypeScript backend and
never landed; errors and requested timing JSON retain stderr. Referenced authored files are not private solely because of an extension
or build-folder name; source inputs, protected locations, hidden segments and
symlinks remain private.

#### Combined Path And Output Formats

The path/output integration uses manifest v10, catalogue v6, review v7, delivery
v5 and bootstrap v2. Live capability descriptors and the inspector wire use v2;
the live index is `live-index-2`, catalogue change snapshots use v3 and baseline
completion markers use v2 with `generated-v10`. Export ownership v3, upload v2
and Plan v1 retain their shapes. See the
[complete format inventory](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-format-versions.md).

File-derived paths replace `id`/`navPath`, and `roots` replaces `entries` and
`entriesDir`. Markdown documents, folders and moves use the incoming path
contract. Every generated file now lives under `mokly-generated/`, including
Markdown resource copies. Manifest v9 and below are earlier baseline output;
catalogue v5 and review v6 and below are unsupported public payloads. Rebuild
with the matching package; no converter is provided. The preview command against
an earlier main base still succeeds with Changes unavailable. Only the explicit
writers take the output lock; immutable in-memory route snapshots replace disk
capture and reject undeclared worker routes.

## 0.14.0 (2026-10-08)


### ⚠ BREAKING CHANGES

* **publish:** mokly publish now requires a clean checkout. Commit, stash or ignore uncommitted files before publishing. There is no override flag.
* Use mokly-viewer/ and generations/, ownership v3 and upload v2. Older services reject publication with the documented version error until their receiver and viewer are updated.
* file-path identity and Markdown documents ([#131](https://github.com/mokly-ai/mokly-cloud/issues/131))
* Path identity removes id, navPath, entries and entriesDir. Use roots and file-derived paths. Rebuild manifest v8 and consume read model v4, review result v5, disclosure storage v4 and /view/<path>/ URLs. Earlier formats, URLs, ids, disclosure keys and configuration are not read or translated. The release note documents manual migration only.

### Features

* **cache:** make .mokly-cache ignore itself ([#145](https://github.com/mokly-ai/mokly-cloud/issues/145)) ([43ae07b](https://github.com/mokly-ai/mokly-cloud/commit/43ae07b6b25ee8af5805430e43ca70f4f20dcff3))
* **deps:** baseline-relative audit and daily update PRs ([#157](https://github.com/mokly-ai/mokly-cloud/issues/157)) ([6bb6421](https://github.com/mokly-ai/mokly-cloud/commit/6bb642193bd6d3fce4a304ab9a8eab25ff85a3d2))
* file-path identity and Markdown documents ([#131](https://github.com/mokly-ai/mokly-cloud/issues/131)) ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))
* **publish:** require a clean checkout ([#168](https://github.com/mokly-ai/mokly-cloud/issues/168)) ([acac1c7](https://github.com/mokly-ai/mokly-cloud/commit/acac1c73b9f3379ef14338485c3dccfa074b7b1c))
* simplify generated output and delivery ([#156](https://github.com/mokly-ai/mokly-cloud/issues/156)) ([b39d89a](https://github.com/mokly-ai/mokly-cloud/commit/b39d89a48b4013c331ac0d20072b1ffb9136c1af))
* tier MockLink asChild placement and add build warnings ([#124](https://github.com/mokly-ai/mokly-cloud/issues/124)) ([f66c274](https://github.com/mokly-ai/mokly-cloud/commit/f66c274d0098ce3c67ff933b043a2cc38661b91e))
* **viewer:** add route-scoped shell bootstraps ([#120](https://github.com/mokly-ai/mokly-cloud/issues/120)) ([b2c82c1](https://github.com/mokly-ai/mokly-cloud/commit/b2c82c1591c91f2550a66c464833b1f864bdab07))
* **xtask:** run the complete gate on Blacksmith Testboxes ([#160](https://github.com/mokly-ai/mokly-cloud/issues/160)) ([fcc5059](https://github.com/mokly-ai/mokly-cloud/commit/fcc50591dd1a8d6d3b85c9c3c8160a6a4270294e))


### Bug Fixes

* **build:** ignore source maps in CSS Modules ([#144](https://github.com/mokly-ai/mokly-cloud/issues/144)) ([f8ab241](https://github.com/mokly-ai/mokly-cloud/commit/f8ab241ff646662b1eb588f0d8ea42331784da24))
* **build:** keep lock directories on release ([#132](https://github.com/mokly-ai/mokly-cloud/issues/132)) ([781da7a](https://github.com/mokly-ai/mokly-cloud/commit/781da7ae3261e6694a5ef5608a91f3e34061f6d0))
* **ci:** publish npm releases from GitHub runners ([#126](https://github.com/mokly-ai/mokly-cloud/issues/126)) ([b4a02a3](https://github.com/mokly-ai/mokly-cloud/commit/b4a02a3014732d6488bdd2f1c33a0efff6421520))
* **deps:** add expiring braces audit exception ([#130](https://github.com/mokly-ai/mokly-cloud/issues/130)) ([1dc9158](https://github.com/mokly-ai/mokly-cloud/commit/1dc91580c750020d8badad81c89987b06c447efa))
* **deps:** apply in-range dependency updates ([#146](https://github.com/mokly-ai/mokly-cloud/issues/146)) ([f1ab129](https://github.com/mokly-ai/mokly-cloud/commit/f1ab12923fdcc848d7f87c5694aa2fdb88d28d5f))
* **deps:** patch source-map-js advisory ([#140](https://github.com/mokly-ai/mokly-cloud/issues/140)) ([ad2b3ec](https://github.com/mokly-ai/mokly-cloud/commit/ad2b3ece65205f45e4aab4c70106dc60c8c95563))
* **export:** read only specifiers in scripts ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))
* prevent output write and frame usage races ([#129](https://github.com/mokly-ai/mokly-cloud/issues/129)) ([800fe9f](https://github.com/mokly-ai/mokly-cloud/commit/800fe9f88a0173429b25baa1bcf41ed9e59b2256))
* **server:** keep the checked closure on reload ([#172](https://github.com/mokly-ai/mokly-cloud/issues/172)) ([eea44b6](https://github.com/mokly-ai/mokly-cloud/commit/eea44b6b4ccb722270a1227244b225b49309da06))
* **viewer:** keep stacked narrow frames reachable ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))
* **xtask:** close Testbox SSH before cleanup to end boxes promptly ([#177](https://github.com/mokly-ai/mokly-cloud/issues/177)) ([3a7be25](https://github.com/mokly-ai/mokly-cloud/commit/3a7be25aad57184ad6e62e7466210f9959e1533e))
* **xtask:** resolve remote verification review findings 4 to 14 ([#164](https://github.com/mokly-ai/mokly-cloud/issues/164)) ([3ce2fb5](https://github.com/mokly-ai/mokly-cloud/commit/3ce2fb554ede6448a9940222ad1ea01e93b1bdd5))


### Performance Improvements

* **test:** run more tests in parallel locally ([#148](https://github.com/mokly-ai/mokly-cloud/issues/148)) ([6bf6251](https://github.com/mokly-ai/mokly-cloud/commit/6bf6251791dc3c02e9c3190a10c0167db156173e))


### Documentation

* present moves in the guides and contracts ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @mokly/viewer bumped from 0.4.0 to 0.5.0

### Upgrade Notes

#### Publish Checkout

`mokly publish` requires a clean checkout before export and before upload.
Commit, stash or ignore uncommitted files. Git-ignored files, this run's `--out`
directory, and Mokly caches and temporary files are excluded. Committed generated
files must match the build; rebuild and commit them when stale. Derived output
must be ignored by Git. Failures use `git-uncommitted` or `build-stale`.
`--no-changes` still needs a committed HEAD but needs no comparison history.
See the [upload contract](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-upload.md). Local export and repository preview
capture keep their existing checkout rules.

#### Removed Options

The current API has no document transformation bridge. Remove
`MoklyConfig.compatibility` and `compatibility.transformer`. The
`CompatibilityConfig`, `CompatibilityTransformer` and
`CompatibilityTransformInput` exports are removed from `@mokly/mokly`.
Render portable HTML and links directly in entries or the configured renderer.
Supplying `compatibility`, including `undefined`, fails with
`compatibility was removed; author portable links directly`.

Catalogue v6 has one fixed layout. The branch-only `generatedPathPrefix`,
`GeneratedPathPrefix`, `FrameMount.generatedPathPrefix` and `FrameMount.route`
never shipped and have no migration API. `currentDocumentPath(route)` and
`currentDocumentRoute(pathname)` use `GENERATED_DIRECTORY` directly. The
catalogue schema version is 6. No DOM prefix override is supported.

Export directories require the current v3 ownership marker or must be empty.
There is no preview-marker migration. Baseline caches accept only complete v10
output and rebuild invalid entries. Only the current generated notice is
nonmaterial; its LF and CRLF forms remain accepted. Format version rejection,
removed-key errors and the service's 426 handling remain unchanged.

Stored `BrowseRecoveryState` requires `changesStatus` and
`filterBaselineDisclosures`; missing values discard that stored snapshot.
General shell snapshots keep their optional live status. Removed records require
`snapshotId` for any non-null `comparisonUrl`. Serve's local comparison endpoint
is not a public catalogue pointer; published pointers retain the generation-only
allowlist.

#### Portable Namespace

The viewer namespace is now `mokly-viewer/`, with comparison generations below
`mokly-viewer/diffs/generations/`. There is no `/__mokly/` alias. Generated HTML,
CSS, assets and the private manifest share `<mockupsDir>/mokly-generated/`.
Exported current resources live under `static/mokly-generated/`, with authored
closure files beside that child under `static/`.

Readers accept source manifest v10, public catalogue v6, delivery v5 and
bootstrap v2 only. The namespace change advances ownership to v3 and upload to
v2 while retaining Plan v1 and content deltas. These supersede the intermediate
format numbers in the earlier upgrade notes below. An older receiver returns
426 with the documented service-version message; an incompatible viewer fails
before reading paths. Mokly Cloud requires the separate receiver/viewer update.
See [namespace compatibility](https://github.com/mokly-ai/mokly-cloud/blob/66e1ba6a/docs/protocol/mokly-viewer-namespace.md#compatibility-failure).

The historical notes retain coverage for earlier releases: `7aba5ec2`
(navigation paths), `d227702e` (identity), `40ab4324` (comparison baseline),
`c16926ba` (baseline and viewer host), and `52ca8548` (delta publishing).
They describe earlier upgrades, not the current API. The path identity note
supersedes their identity, navigation and format guidance.

## 0.13.0 (2026-09-30)


### ⚠ BREAKING CHANGES

* **publish:** `mokly publish` no longer uploads one catalogue archive; it runs the plan, blob and complete exchange documented in docs/protocol/mokly-upload.md, so receivers must implement that exchange. Export ownership markers are schema 2 with per-file SHA-256 digests and sizes; schema 1 markers are rejected, so export directories written by earlier releases must be removed before exporting again. Successful plain publish output is now `Published Mokly catalogue. <uploaded> files uploaded, <unchanged> unchanged.` or `Mokly catalogue already published for this commit.`, optionally followed by the viewer URL line.
* defineCollection, collection, and the collection types are removed; place entries with navPath or nested folder(). Generated manifests are schema v6 and the public catalogue read model is v2 (folder nodes, navPath, no collections or ancestors). Rebuild generated output after upgrading.

### Features

* add co-located entries and screen variants ([ce3da27](https://github.com/mokly-ai/mokly-cloud/commit/ce3da27f2c5d9d9c8e7fbb4faf1b9cac5b167a33))
* **design:** add the disabled and validation roles ([d4228f9](https://github.com/mokly-ai/mokly-cloud/commit/d4228f90b97b2698a1b6bed53ddbdf446d4750c8))
* **publish:** upload catalogue content deltas ([#122](https://github.com/mokly-ai/mokly-cloud/issues/122)) ([0c8245f](https://github.com/mokly-ai/mokly-cloud/commit/0c8245f8dd3d6fd9802f8d2bf9cdea43819f9a69))
* replace collections with navigation paths ([#123](https://github.com/mokly-ai/mokly-cloud/issues/123)) ([b4314fe](https://github.com/mokly-ai/mokly-cloud/commit/b4314fec74ea931862a8ab2afab69d560040396a))
* **viewer:** add Auto/Light/Dark appearance ([#96](https://github.com/mokly-ai/mokly-cloud/issues/96)) ([d4228f9](https://github.com/mokly-ai/mokly-cloud/commit/d4228f90b97b2698a1b6bed53ddbdf446d4750c8))
* **viewer:** adopt the mokly-cloud logo ([#119](https://github.com/mokly-ai/mokly-cloud/issues/119)) ([3699c56](https://github.com/mokly-ai/mokly-cloud/commit/3699c56619fd9450a001547ffc7e92b9f8536fba))
* **viewer:** align comparison pane scrolling ([#121](https://github.com/mokly-ai/mokly-cloud/issues/121)) ([d71b03b](https://github.com/mokly-ai/mokly-cloud/commit/d71b03b7dc40710ef8b187beb6a25ea7a07d6fda))


### Bug Fixes

* align screen variants and history ([#115](https://github.com/mokly-ai/mokly-cloud/issues/115)) ([2ec4d83](https://github.com/mokly-ai/mokly-cloud/commit/2ec4d837df2c2fdbd74453b5844a36bd9b4272bf))
* **ci:** align workflow tests with Blacksmith ([74043d2](https://github.com/mokly-ai/mokly-cloud/commit/74043d2ca8e45c18264b25c63882ea81e58b568d))
* **ci:** await navigation disclosure transitions ([#108](https://github.com/mokly-ai/mokly-cloud/issues/108)) ([2dac7b0](https://github.com/mokly-ai/mokly-cloud/commit/2dac7b04ab60dd3cb3729bdbb119b5d195e07ba8))
* **ci:** drain fixtures before removal ([d3d3e4c](https://github.com/mokly-ai/mokly-cloud/commit/d3d3e4ceae1241f979a540bacb5cdbbd38c75008))
* **ci:** drain fixtures before removal ([c19cccb](https://github.com/mokly-ai/mokly-cloud/commit/c19cccb969f495e0ed4dfd0798341e511640af6f))
* **ci:** enforce fixture-owned teardown ([a8e2ea4](https://github.com/mokly-ai/mokly-cloud/commit/a8e2ea4ff765be1342166c1e7a09017e9ee8972b))
* **ci:** enforce fixture-owned teardown ([a32b9f2](https://github.com/mokly-ai/mokly-cloud/commit/a32b9f292c4b2d1a7fe92b75b59c0f7ffdc45292))
* **ci:** pin release checkout action ([a59aab2](https://github.com/mokly-ai/mokly-cloud/commit/a59aab2ea8134ac1b4cc0d86ca5293aa4c50eb76))
* **ci:** prevent hydration timeouts and shutdown hangs ([47c5197](https://github.com/mokly-ai/mokly-cloud/commit/47c5197976ed65d5e89562c507e53f0bac067762))
* **ci:** resolve Node 24 once per run ([#113](https://github.com/mokly-ai/mokly-cloud/issues/113)) ([a233cbd](https://github.com/mokly-ai/mokly-cloud/commit/a233cbded960c3a753e111d9c2a46ef161fed989))
* **ci:** reuse one Node 24 version across jobs ([bbba28e](https://github.com/mokly-ai/mokly-cloud/commit/bbba28e3a61b9bc9ca650dbd1ce94e6f3449326b))
* **cli:** arm shutdown before ready output ([#106](https://github.com/mokly-ai/mokly-cloud/issues/106)) ([0216610](https://github.com/mokly-ai/mokly-cloud/commit/02166103317b312de2ecb0e1ffc63b4065136dfe))
* complete entry discovery follow-up ([#111](https://github.com/mokly-ai/mokly-cloud/issues/111)) ([5ea5258](https://github.com/mokly-ai/mokly-cloud/commit/5ea52589acb697cc375f4c2649056d257fa343f3))
* **viewer:** resolve effective views ([#112](https://github.com/mokly-ai/mokly-cloud/issues/112)) ([d665d06](https://github.com/mokly-ai/mokly-cloud/commit/d665d066388a1e21efc0016f32536909e040acdd))


### Performance Improvements

* **ci:** gate Node 24 checks on release PRs ([#114](https://github.com/mokly-ai/mokly-cloud/issues/114)) ([a8f408d](https://github.com/mokly-ai/mokly-cloud/commit/a8f408d16738e8d5461b23fdc32cd94198143038))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @mokly/viewer bumped from 0.3.0 to 0.4.0

### Upgrade Notes

#### Navigation Path Upgrade

The navigation-path upgrade removes `defineCollection`, `collection`, and their
exported types; adds per-entry `navPath` and nested `folder()` authoring; and
replaces collection edges with independent section folder trees. Consumers must
regenerate manifest v7 and adopt catalogue read model v3. Obsolete
`collection:` disclosure keys are ignored on restore.

Migrate the released `@mokly/mokly` exports as follows:

- Replace `defineCollection` and its `CollectionInput` with `defineRoot` and
  `RootInput` when authoring a tree, or put `navPath` directly on independent
  entries. Nesting now defines membership, so remove `childIds`.
- Remove `CollectionDefinition`; folders are structure, not
  `RegistryDefinition` entries, and therefore have no id, description, or
  rationale of their own.
- Replace `collection` and `NestedCollectionInput` with `folder` and
  `NestedFolderInput`. Keep `title`, `children`, and inherited metadata, but
  remove the former `id`, `description`, `rationale`, and `segment` fields;
  `title` is the navigation-path label.
- Replace `RoutedEntryInput` with `EntryInput`, omit `route`, and supply
  `navPath` only when the entry belongs below folder labels. Kind and id derive
  the document path.

#### Identity Upgrade

The identity upgrade derives paths from kind and id, removes authored `route`,
`slug`, `segment`, and root `path`, and makes component variants global entries.
The `defineComponent()` return changes from `.entry` to `.entries`; export that
parent-first array of the component and its variant entries. Consumers adopt
manifest v7, catalogue v3, review v4, and delivery v3; `/id/` URLs no longer
exist.

Migrate the released `@mokly/viewer/data` exports as follows:

- Replace `catalogueViewHref` with `viewHref`: change the arguments from
  `(route)` to `(kind, id)`. Callers pass entry identity instead of a stored
  route.
- Remove `publicPath` calls. Catalogue v3 has no public document or view path
  fields to validate; derive documents with `entryRoute` using `(kind, id)` and
  rendered views with `viewRoute` using
  `(kind, id, viewport, colorScheme)` when an artifact path is required.
- Replace `pagePreviewPath` with `pagePreviewMetadataPath` for the metadata file
  inside a comparison generation, changing the argument from the complete
  generation-prefixed path to `(id)`. Use `snapshotPagePath` with `(id)` for the
  retained page document.
- Replace `componentFragmentRoute` with `viewRoute`: change the arguments from
  `(route, variantId, viewport, colorScheme?)` to
  `("component", variantId, viewport, colorScheme?)`. The component parent's
  route is no longer an argument because every variant is an entry.
- Replace `ManifestV5` with `ManifestV7`, `ReviewResultV3` with
  `ReviewResultV4`, and `ScreenReviewV3` with `ScreenReviewV4`. The current
  types use identity and view axes instead of stored artifact routes.

Migrate the released `@mokly/viewer` root types as follows:

- Replace `CatalogueCollection` with the `kind: "folder"` branch of
  `CatalogueNode` and consume folders through `CatalogueReadModel.tree`.
  Folders are structural and no longer carry collection ids, entry metadata,
  or `childIds`.
- Replace `CatalogueRoutedEntry` with `CatalogueRecord`. The current union
  addresses catalogue records by kind and id and has no stored route.
- Replace `CatalogueVariant` with `CatalogueComponentVariant`. A component
  variant is now a complete catalogue entry with global identity, navigation
  metadata, and `variantOf` instead of a local object inside its parent.

Entry ids now reject a value that is exactly `aux`, `con`, `nul`, `prn`,
`com1` through `com9`, or `lpt1` through `lpt9`, using the case-insensitive
`isWindowsDeviceName` rule. This applies to every global entry id, including
screen and component variants, because the id becomes a filename stem; tags,
logical-link syntax, and `ReviewIgnore` ids retain the plain kebab-case grammar.
Registry preparation reports `invalid-id` with
`id must be globally unique kebab-case`; component authoring can report the
same detail, or `variant id must be globally unique kebab-case`, at its earlier
validation boundary. Rename the entry to a descriptive kebab-case id that is
not one of those reserved device names and update references to it.

The old `?variant=<id>` query is no longer a selector. The current route parser
opens the entry named by the URL pathname and ignores every `variant` query
value, so a parent URL stays on the parent rather than opening that id; the
unrecognized query can remain in the initially loaded address, but Mokly's next
generated navigation does not carry it. Link a variant as its own entry with
`viewHref(kind, variantId)`.

#### Comparison Baseline

Comparisons require a base built by this Mokly version. An earlier base makes
Changes unavailable until the base includes this version, while export and
publish still complete without Changes.

#### Delta Publishing

`mokly publish` now uses the content-addressed Plan, Blob, and Complete exchange
instead of sending one archive containing the complete exported catalogue.
Independent receivers must accept the v1 Plan archive, answer with the missing
content digests and upload URLs, verify raw Blob PUTs by digest and size, and
make Complete idempotent under the documented first-publication rule. Clients
upload only content the receiver does not already hold.

Export ownership marker schema 2 replaces schema 1. Each owned file is recorded
as `{ path, sha256, size }`, and the marker covers the exact finalized bytes that
the exchange addresses. Export folders written by earlier releases are not
recognized as owned: move any files you added, delete the old export folder,
and export again. The public `export-ownership-v1.json` compatibility fixture is
removed; receiver conformance uses `export-ownership-v2.json`.

The new `--upload-concurrency <n>` publish option controls parallel Blob PUTs.
It accepts integers from 1 through 32 and defaults to 8.

#### Viewer Host API

Viewer hosts must remove `ViewerSelection.variantId` and
`InstanceRef.variantId`; `ScreenNavigateEvent` removes `route` and `variantId`
and becomes `{ screenId, snapshotId?, fragment?, navigation? }`. Its optional
`snapshotId` is present only when the committed historical record publishes an
opaque identity.

Release notes and the close-out commit use a `BREAKING CHANGE:` footer naming
the applicable upgrades above; the release PR owns versions and changelogs.

## 0.12.0 (2026-09-22)


### Features

* **cli:** color rich success ticks green ([#91](https://github.com/mokly-ai/mokly-cloud/issues/91)) ([48af447](https://github.com/mokly-ai/mokly-cloud/commit/48af447ce2834bc4b03266066a2210845aab18c4))
* **cli:** improve terminal experience ([#85](https://github.com/mokly-ai/mokly-cloud/issues/85)) ([ddb263b](https://github.com/mokly-ai/mokly-cloud/commit/ddb263ba694f94484debbea73916f67226d5b1f5))
* show previous versions of removed pages and screens ([#98](https://github.com/mokly-ai/mokly-cloud/issues/98)) ([a177abd](https://github.com/mokly-ai/mokly-cloud/commit/a177abd22da825576a11c7d102232c71b7d83f32))
* **viewer:** hydrate the shared Browse shell ([#95](https://github.com/mokly-ai/mokly-cloud/issues/95)) ([b5c9f07](https://github.com/mokly-ai/mokly-cloud/commit/b5c9f07dc70290c990f9608fc0d75e58188a50b5))
* **viewer:** present removed previews as viewer-owned documents ([#104](https://github.com/mokly-ai/mokly-cloud/issues/104)) ([f23c376](https://github.com/mokly-ai/mokly-cloud/commit/f23c376966343a226a8b7e76aee32a784cf08fa4))


### Bug Fixes

* align mobile inspector surface ([#92](https://github.com/mokly-ai/mokly-cloud/issues/92)) ([310749a](https://github.com/mokly-ai/mokly-cloud/commit/310749aa2b715638ee95bf610657f45ef949f463))
* **release:** extend registry retry window ([#86](https://github.com/mokly-ai/mokly-cloud/issues/86)) ([8c4701f](https://github.com/mokly-ai/mokly-cloud/commit/8c4701f7bc26347d0b061cf4e78e0e2ef0e400a0))
* **shell:** match inspector divider to nav divider ([#90](https://github.com/mokly-ai/mokly-cloud/issues/90)) ([9bd6f20](https://github.com/mokly-ai/mokly-cloud/commit/9bd6f20ab10cc8fb403de68359de59dd82d94141))
* **viewer:** authenticate frame document handoffs ([#99](https://github.com/mokly-ai/mokly-cloud/issues/99)) ([b95ad47](https://github.com/mokly-ai/mokly-cloud/commit/b95ad472c04768e777bc8f2d3b0555380f0e8f61))
* **viewer:** repair embedded stylesheet layout ([#103](https://github.com/mokly-ai/mokly-cloud/issues/103)) ([dde661c](https://github.com/mokly-ai/mokly-cloud/commit/dde661c7695773170e8c86ee1960bf9e4eab144c))


### Performance Improvements

* **ci:** parallelize verification suites ([#93](https://github.com/mokly-ai/mokly-cloud/issues/93)) ([3f6ea42](https://github.com/mokly-ai/mokly-cloud/commit/3f6ea4265129112d7626c1fc16e6d100b33fdf4f))
* **review:** skip unchanged component view comparisons ([#94](https://github.com/mokly-ai/mokly-cloud/issues/94)) ([20e55ca](https://github.com/mokly-ai/mokly-cloud/commit/20e55ca02a7274b659031b2295bc4d3e92360767))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @mokly/viewer bumped from 0.2.0 to 0.3.0

## 0.11.0 (2026-09-17)


### Features

* default generated output to derived ([#81](https://github.com/mokly-ai/mokly-cloud/issues/81)) ([37a5ea8](https://github.com/mokly-ai/mokly-cloud/commit/37a5ea8919c880327e6baf88a3d9e7fa76975852))
* **docs:** ship the CLI guides in the package ([#82](https://github.com/mokly-ai/mokly-cloud/issues/82)) ([9296ee3](https://github.com/mokly-ai/mokly-cloud/commit/9296ee322b65f4fce992b464ca7da46ebcd963eb))
* **viewer:** add comment anchoring primitives ([#84](https://github.com/mokly-ai/mokly-cloud/issues/84)) ([adac9e1](https://github.com/mokly-ai/mokly-cloud/commit/adac9e1d56549a5ba164bf90508a93fd59d34e44))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @mokly/viewer bumped from 0.1.0 to 0.2.0

## 0.10.0 (2026-09-17)


### Features

* add @mokly/viewer embeddable viewer package ([#76](https://github.com/mokly-ai/mokly-cloud/issues/76)) ([d7b0ac3](https://github.com/mokly-ai/mokly-cloud/commit/d7b0ac356b9397caf1db4e8c88add161da8c0f1b))
* upstream the Mokabook 0.8.0 consumer patch ([#74](https://github.com/mokly-ai/mokly-cloud/issues/74)) ([7ca301c](https://github.com/mokly-ai/mokly-cloud/commit/7ca301c04ca898db6ff60b110beb213ec740b004))
* **xtask:** add commit-title-lint gate ([7ca301c](https://github.com/mokly-ai/mokly-cloud/commit/7ca301c04ca898db6ff60b110beb213ec740b004))


### Bug Fixes

* **release:** pin viewer initial version ([#78](https://github.com/mokly-ai/mokly-cloud/issues/78)) ([65feea8](https://github.com/mokly-ai/mokly-cloud/commit/65feea88c876ee79a5bd1feef16705caa66eebbc))
* **serve:** drop dead anchor guard in localHost ([7ca301c](https://github.com/mokly-ai/mokly-cloud/commit/7ca301c04ca898db6ff60b110beb213ec740b004))
* **serve:** surface worker render failures on the server ([7ca301c](https://github.com/mokly-ai/mokly-cloud/commit/7ca301c04ca898db6ff60b110beb213ec740b004))
* **serve:** validate transferred exclusions without re-prepending ([7ca301c](https://github.com/mokly-ai/mokly-cloud/commit/7ca301c04ca898db6ff60b110beb213ec740b004))


### Performance Improvements

* **build:** cache compiled exclusion matchers per config ([7ca301c](https://github.com/mokly-ai/mokly-cloud/commit/7ca301c04ca898db6ff60b110beb213ec740b004))
* **workspace:** dedupe affected usages in one pass ([7ca301c](https://github.com/mokly-ai/mokly-cloud/commit/7ca301c04ca898db6ff60b110beb213ec740b004))

## 0.9.0 (2026-09-15)


### ⚠ BREAKING CHANGES

* npm consumers must install and import @mokly/mokly; the unscoped name is not a package alias.
* Install and import @mokly/mokly. The unscoped name is not a package alias; the CLI remains mokly.
* rename package to Mokly ([#66](https://github.com/mokly-ai/mokly-cloud/issues/66))
* rename package to Mokly

### Features

* add CSS change attribution ([#72](https://github.com/mokly-ai/mokly-cloud/issues/72)) ([4869b4a](https://github.com/mokly-ai/mokly-cloud/commit/4869b4a3775a615aa9f65b6038ed9522845a12b7))
* add derived baseline output ([#70](https://github.com/mokly-ai/mokly-cloud/issues/70)) ([9af53be](https://github.com/mokly-ai/mokly-cloud/commit/9af53beb1dc09c3ff9381fccf4ff5bc52eafb5b5))
* **design:** add stylesheet evidence mockups ([4869b4a](https://github.com/mokly-ai/mokly-cloud/commit/4869b4a3775a615aa9f65b6038ed9522845a12b7))
* **design:** depict stylesheet evidence inside a loaded comparison ([4869b4a](https://github.com/mokly-ai/mokly-cloud/commit/4869b4a3775a615aa9f65b6038ed9522845a12b7))
* publish catalogues to upload services ([#71](https://github.com/mokly-ai/mokly-cloud/issues/71)) ([9580d74](https://github.com/mokly-ai/mokly-cloud/commit/9580d74d8b9027073099ab71abaa9dfc91a7ac5e))
* rename package to Mokly ([96a7ca6](https://github.com/mokly-ai/mokly-cloud/commit/96a7ca66ba89e24017152368e2154e75230e9f9a))
* rename package to Mokly ([#66](https://github.com/mokly-ai/mokly-cloud/issues/66)) ([f0fcfa9](https://github.com/mokly-ai/mokly-cloud/commit/f0fcfa9bbc595defd5efd3991d6deda6ef1574a1))
* **review:** add the review.css-analysis timing span ([4869b4a](https://github.com/mokly-ai/mokly-cloud/commit/4869b4a3775a615aa9f65b6038ed9522845a12b7))
* **shell:** split catalogue navigation into sections ([#60](https://github.com/mokly-ai/mokly-cloud/issues/60)) ([83b377a](https://github.com/mokly-ai/mokly-cloud/commit/83b377a54c5005f7f15800549bcc5cf4544dcda4))


### Bug Fixes

* address Mokly migration review findings ([681db1a](https://github.com/mokly-ai/mokly-cloud/commit/681db1aa2ed63dc94f5bb40b563a2a95ff526167))
* **benchmark:** expect zero Changes for an unrelated shared-rule edit ([4869b4a](https://github.com/mokly-ai/mokly-cloud/commit/4869b4a3775a615aa9f65b6038ed9522845a12b7))
* **design:** show impact screens as plain previews and fix card spacing ([4869b4a](https://github.com/mokly-ai/mokly-cloud/commit/4869b4a3775a615aa9f65b6038ed9522845a12b7))
* keep added and removed screens current-only ([#64](https://github.com/mokly-ai/mokly-cloud/issues/64)) ([9301443](https://github.com/mokly-ai/mokly-cloud/commit/93014436aea164d76c504d2d06a4edde98f5025c))
* load selected comparisons and recover expired snapshots ([#62](https://github.com/mokly-ai/mokly-cloud/issues/62)) ([b19dc62](https://github.com/mokly-ai/mokly-cloud/commit/b19dc627f78354863ddf60478f3cfa6671ffdfa2))
* pack bootstrap from the exact source tip ([aeb9a26](https://github.com/mokly-ai/mokly-cloud/commit/aeb9a26c510621dbc37b1a8a84552ec42bfa2736))
* preserve catalogue state on evidence updates ([#59](https://github.com/mokly-ai/mokly-cloud/issues/59)) ([7cefa42](https://github.com/mokly-ai/mokly-cloud/commit/7cefa427a1612458c0f9f7f40ed205aa02c12687))
* preserve Usage link focus during updates ([#63](https://github.com/mokly-ai/mokly-cloud/issues/63)) ([e0dc6d1](https://github.com/mokly-ai/mokly-cloud/commit/e0dc6d10163e79e0b991d1cd25b53778810dffe7))
* publish under the Mokly npm scope ([#67](https://github.com/mokly-ai/mokly-cloud/issues/67)) ([bf1f5be](https://github.com/mokly-ai/mokly-cloud/commit/bf1f5be35f7296a185081b0cb830e068577eb598))
* publish under the Mokly npm scope ([#69](https://github.com/mokly-ai/mokly-cloud/issues/69)) ([5b4c647](https://github.com/mokly-ai/mokly-cloud/commit/5b4c647b6138fa08d65a7573f01b1c342ec9b019))
* **review:** preserve function-name boundaries in CSS serialization ([4869b4a](https://github.com/mokly-ai/mokly-cloud/commit/4869b4a3775a615aa9f65b6038ed9522845a12b7))

## 0.8.0 (2026-09-11)


### ⚠ BREAKING CHANGES

* remove legacy configuration and exported types, automatic source discovery, comment-component expansion, legacy lint options and route aliases. Consumers must register document pages, preserve explicit routes, and regenerate v4 output through the documented ownership migration. The legacy renderer and raw HTML fixture are intentionally removed; shared change metadata replaces the removed-screen helper without removing screen support.

### Features

* unify catalogue pages and optional published Changes ([#54](https://github.com/futex-ai/mokabook/issues/54)) ([b5065a6](https://github.com/futex-ai/mokabook/commit/b5065a68b5ecb2f3bdc327a26659bcd6d9a3b2ff))


### Bug Fixes

* **server:** allow five-minute watched startup ([#56](https://github.com/futex-ai/mokabook/issues/56)) ([bdb2125](https://github.com/futex-ai/mokabook/commit/bdb212555fb4e01156ead1bcc1a8b38d67876925))


### Performance Improvements

* start large catalogues with on-demand previews ([#57](https://github.com/futex-ai/mokabook/issues/57)) ([aab65ab](https://github.com/futex-ai/mokabook/commit/aab65abcb7ae96e111268cf88ba890c82b0c7d2c))

## 0.7.1 (2026-09-11)


### Bug Fixes

* **ci:** isolate comparison test baselines ([#51](https://github.com/futex-ai/mokabook/issues/51)) ([4d1fb34](https://github.com/futex-ai/mokabook/commit/4d1fb348589255961c9ca37ee833fdcce9860c1a))

## 0.7.0 (2026-09-10)


### ⚠ BREAKING CHANGES

* use mokabook serve and select a screen comparison instead of invoking mokabook review or opening a standalone Review report.

### Features

* add consumer static catalogue export ([#49](https://github.com/futex-ai/mokabook/issues/49)) ([a0e349a](https://github.com/futex-ai/mokabook/commit/a0e349a06bac83a1f873d7ee4980b6504ad1cfdf))
* add MockLinks to the Mokabook catalogue ([#46](https://github.com/futex-ai/mokabook/issues/46)) ([93ac778](https://github.com/futex-ai/mokabook/commit/93ac77848993bf1757eceac9387aef485823acf2))
* adopt screen stack logo ([#44](https://github.com/futex-ai/mokabook/issues/44)) ([815405e](https://github.com/futex-ai/mokabook/commit/815405e8206f4db1ae44ef005c04b6a658bceaaa))
* move screen diffs into Changes ([#40](https://github.com/futex-ai/mokabook/issues/40)) ([b1d74a5](https://github.com/futex-ai/mokabook/commit/b1d74a5390341f8fb9a851f3e59f0cb3183e280c))
* **shell:** make navigation resizable ([#38](https://github.com/futex-ai/mokabook/issues/38)) ([b45327a](https://github.com/futex-ai/mokabook/commit/b45327a722e0f16a214005a91692709f7181d481))
* support MockLink child controls ([#42](https://github.com/futex-ai/mokabook/issues/42)) ([f11e516](https://github.com/futex-ai/mokabook/commit/f11e516d144b4616986423ccf3e8ed86095eed21))


### Bug Fixes

* **browse:** preserve collapsed groups across navigation ([#35](https://github.com/futex-ai/mokabook/issues/35)) ([ef66bf2](https://github.com/futex-ai/mokabook/commit/ef66bf219e7a846f5660f55ef6359ae0d07d5823))
* collapse details inspector by default ([#41](https://github.com/futex-ai/mokabook/issues/41)) ([9398ff6](https://github.com/futex-ai/mokabook/commit/9398ff64fb5a115a4aa3a08c910176ebd10d03a3))
* focus Changes on reviewable screen output ([#47](https://github.com/futex-ai/mokabook/issues/47)) ([a5ecbc0](https://github.com/futex-ai/mokabook/commit/a5ecbc06d6169ec4af5329d52b6f13b2cd2f0276))
* **search:** match authored page IDs ([#39](https://github.com/futex-ai/mokabook/issues/39)) ([1dcfb67](https://github.com/futex-ai/mokabook/commit/1dcfb67ce1e058051f5f1d0e76e3042ad9d40cc3))
* **shell:** draw copy and expand as legible icons ([#50](https://github.com/futex-ai/mokabook/issues/50)) ([aa5adea](https://github.com/futex-ai/mokabook/commit/aa5adea1b7d00fbfc4c3c3cf5e95c553635ccd2f))
* **shell:** replace tiny search glyph with a legible search icon ([#43](https://github.com/futex-ai/mokabook/issues/43)) ([bb3a22f](https://github.com/futex-ai/mokabook/commit/bb3a22facae6b98355c4e20effdfd47676f8fdb6))

## 0.6.0 (2026-08-26)


### Features

* infer breadcrumbs from hierarchy ([#29](https://github.com/futex-ai/mokabook/issues/29)) ([f8aa5fc](https://github.com/futex-ai/mokabook/commit/f8aa5fcfb129fa6602f3b88da2343200f9b64a4a))
* navigate catalogue links through Browse ([#30](https://github.com/futex-ai/mokabook/issues/30)) ([4c3fd17](https://github.com/futex-ai/mokabook/commit/4c3fd17ad4d3a2bd7b42c3c21912dd17ff7e1d14))


### Bug Fixes

* **browse:** persist details before navigation ([#32](https://github.com/futex-ai/mokabook/issues/32)) ([9292dbc](https://github.com/futex-ai/mokabook/commit/9292dbcb4b64a685ec64269d55ac0cbcd57bd483))
* ignore compatibility nav paths in Changed ([#33](https://github.com/futex-ai/mokabook/issues/33)) ([6acfa2a](https://github.com/futex-ai/mokabook/commit/6acfa2a30e4fc920a6daec06ac0a9b4929a0e58e))

## 0.5.1 (2026-08-11)


### Bug Fixes

* compare branch changes from merge base ([#27](https://github.com/futex-ai/mokabook/issues/27)) ([f2c7dd2](https://github.com/futex-ai/mokabook/commit/f2c7dd26062825b079310438268832324980a882))

## 0.5.0 (2026-08-07)


### Features

* **example:** dark fragments become readable - dark accent [#7](https://github.com/futex-ai/mokabook/issues/7)fae95 ([c92e6e5](https://github.com/futex-ai/mokabook/commit/c92e6e5d69445309eb633a43ca69c924da34a0a2))
* native light/dark color scheme support ([#26](https://github.com/futex-ai/mokabook/issues/26)) ([c92e6e5](https://github.com/futex-ai/mokabook/commit/c92e6e5d69445309eb633a43ca69c924da34a0a2))


### Bug Fixes

* **browse:** remember details disclosure ([#24](https://github.com/futex-ai/mokabook/issues/24)) ([7e12e79](https://github.com/futex-ai/mokabook/commit/7e12e79115010b62b3a19b002ba1defc8731e1f9))
* **preview:** the static snapshot now rewrites data-fragment-light ([c92e6e5](https://github.com/futex-ai/mokabook/commit/c92e6e5d69445309eb633a43ca69c924da34a0a2))

## 0.4.0 (2026-07-28)


### Features

* **shell:** add a phone status band ([#21](https://github.com/futex-ai/mokabook/issues/21)) ([48e8007](https://github.com/futex-ai/mokabook/commit/48e8007a31659c2a53d9e9489f5efb36f5900a6c))


### Performance Improvements

* **review:** speed large catalogue loading ([#23](https://github.com/futex-ai/mokabook/issues/23)) ([bd28247](https://github.com/futex-ai/mokabook/commit/bd28247d88405a9cfb5a94efa9d509bec444a9fd))

## 0.3.0 (2026-07-23)


### Features

* **review:** serve Review at /review in the shell design ([#19](https://github.com/futex-ai/mokabook/issues/19)) ([bf06cbb](https://github.com/futex-ai/mokabook/commit/bf06cbb336d435192902da9f55155c8c2504c019))


### Bug Fixes

* **release:** retry registry propagation ([#16](https://github.com/futex-ai/mokabook/issues/16)) ([c7bbf23](https://github.com/futex-ai/mokabook/commit/c7bbf23429d39f6e1d536b5c23e0e64cf8e83105))
* **review:** keep served artifacts current ([#20](https://github.com/futex-ai/mokabook/issues/20)) ([8fff547](https://github.com/futex-ai/mokabook/commit/8fff547ba05cd5ff542bb03242d7950e61b681d4))

## 0.2.0 (2026-07-22)


### Features

* add pull request preview deployments ([#12](https://github.com/futex-ai/mokabook/issues/12)) ([37b7dc3](https://github.com/futex-ai/mokabook/commit/37b7dc34190ab076d05f44ab4de334febafdc8df))
* move viewport switch into header ([#11](https://github.com/futex-ai/mokabook/issues/11)) ([d5ee0be](https://github.com/futex-ai/mokabook/commit/d5ee0be162f27ad41bec9e3f12bd57a374f2cff0))


### Bug Fixes

* **browse:** copy IDs without navigation ([#13](https://github.com/futex-ai/mokabook/issues/13)) ([5123150](https://github.com/futex-ai/mokabook/commit/51231500f0c40eb1c72278a7f64ce4d4843cacd7))
* **release:** install before auditing signatures ([#8](https://github.com/futex-ai/mokabook/issues/8)) ([05b95d3](https://github.com/futex-ai/mokabook/commit/05b95d33291a32288397973402e11fb63b385f7c))
* **server:** advance past occupied ports ([#15](https://github.com/futex-ai/mokabook/issues/15)) ([9e416c2](https://github.com/futex-ai/mokabook/commit/9e416c229706df8f9eb0b98876843c37513c6f24))

## 0.1.0 (2026-07-20)


### Features

* **example:** prove the consumer contract against the real Firna stack - ([2b3827e](https://github.com/futex-ai/mokabook/commit/2b3827e7572c85a82696a1cc47d8bdee2e3dc14c))
* establish an app-independent Mokabook framework ([#1](https://github.com/futex-ai/mokabook/issues/1)) ([2b3827e](https://github.com/futex-ai/mokabook/commit/2b3827e7572c85a82696a1cc47d8bdee2e3dc14c))
* rebuild the served Browse shell to the refined Mockbook design from ([2b3827e](https://github.com/futex-ai/mokabook/commit/2b3827e7572c85a82696a1cc47d8bdee2e3dc14c))

## Changelog

All notable changes to Mokabook will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and releases use [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

### Added

- Rule-level attribution for linked stylesheet changes, with matched styles and
  examined-and-excluded evidence in Details for screen and component catalogues.
  Unrelated or formatting-only rules no longer add consumers to Changes;
  unresolved rules retain conservative impact evidence. Opt-in diagnostics
  include CSS analysis timings.
- Initial app-independent Mokabook package foundation.
- Typed config discovery and public registry/Review authoring helpers.
- Deterministic React-to-static-HTML build and non-mutating output checks.
- Manifest-backed responsive Browse server with transactional watched lifecycle.
- Git-based per-viewport Review artifacts, comparison UI, and ignore normalization.
- Packed ESM, NodeNext, clean-cache npx, themed, and Juno-shaped
  consumer verification.
- Consumer-owned module resolution, legacy exclusions, and a temporary typed
  document compatibility bridge for staged migrations.
- Minimum/release-runtime CI plus release-please and tokenless npm trusted
  publishing automation.
