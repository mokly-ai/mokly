# Changelog

## [0.14.0](https://github.com/mokly-ai/mokly/compare/desktop-v0.13.0...desktop-v0.14.0) (2027-01-02)


### ⚠ BREAKING CHANGES

* **cloud:** let agents create threads with their own permission ([#481](https://github.com/mokly-ai/mokly/issues/481))

### Features

* **app:** say that GitHub or billing opens soon before a press ([#562](https://github.com/mokly-ai/mokly/issues/562)) ([af05846](https://github.com/mokly-ai/mokly/commit/af058461d460aa091c2371e4c9fd5651a8a69529))
* **cloud:** let agents create threads with their own permission ([#481](https://github.com/mokly-ai/mokly/issues/481)) ([ee3ba41](https://github.com/mokly-ai/mokly/commit/ee3ba41287fe671f6753613847c69024ecba54fa))
* **cloud:** let outside AI agents read catalogues and comments over MCP ([#144](https://github.com/mokly-ai/mokly/issues/144)) ([b311c0c](https://github.com/mokly-ai/mokly/commit/b311c0cfc82d18e8c6f73ef46f44cff8fb532733))
* **viewer:** show every selected view of a use case's steps ([#455](https://github.com/mokly-ai/mokly/issues/455)) ([0ad9b16](https://github.com/mokly-ai/mokly/commit/0ad9b16a996584c0b4a22194aeb887ff9315f58f))


### Bug Fixes

* **app:** end a running Try again when the reader presses Stop ([#495](https://github.com/mokly-ai/mokly/issues/495)) ([6c79ff2](https://github.com/mokly-ai/mokly/commit/6c79ff23d7199f1c6a4a0e6c8bfc492b0dad76e0))
* **app:** end a Try again at a Stop from another window ([#499](https://github.com/mokly-ai/mokly/issues/499)) ([27a402e](https://github.com/mokly-ai/mokly/commit/27a402e3bafd8c0ff57b554fccb9c4aa01ffaad7))
* **app:** end a Try again at a Stop that a lost answer hid ([#504](https://github.com/mokly-ai/mokly/issues/504)) ([1a7ce2f](https://github.com/mokly-ai/mokly/commit/1a7ce2fecc8f14a0211b44898953996e72f95ef0))
* **app:** keep a refused message's cause for each Agent session ([#482](https://github.com/mokly-ai/mokly/issues/482)) ([04f4e04](https://github.com/mokly-ai/mokly/commit/04f4e046a2060c61ad83c1fa9ed7462de521b346))
* **app:** keep the page's address exact when a viewer overlay opens or closes ([#551](https://github.com/mokly-ai/mokly/issues/551)) ([43e8980](https://github.com/mokly-ai/mokly/commit/43e8980210297853216c1df4d49378fd2fc584d3))
* **app:** keep the reader's tab when a message of an earlier visit goes ([#487](https://github.com/mokly-ai/mokly/issues/487)) ([2d4e701](https://github.com/mokly-ai/mokly/commit/2d4e7014345c009cd9b533a4dee0751304ab3c5b))
* **app:** keep the rest of a retry when the reader leaves the branch ([#489](https://github.com/mokly-ai/mokly/issues/489)) ([2a0a5f2](https://github.com/mokly-ai/mokly/commit/2a0a5f2c7a33676489009e07cf689c00963d9d83))
* **app:** keep the stage on a press of the active thread ([#476](https://github.com/mokly-ai/mokly/issues/476)) ([d34f780](https://github.com/mokly-ai/mokly/commit/d34f780a630a98a543de96c785a70607880cd415))
* **app:** let every panel and settings question scroll on a phone ([#564](https://github.com/mokly-ai/mokly/issues/564)) ([3e15a60](https://github.com/mokly-ai/mokly/commit/3e15a602dbc713c8ca8464fb272bc06b953484d5))
* **app:** repair four small faults of the viewer bar and its menus ([#554](https://github.com/mokly-ai/mokly/issues/554)) ([61ff707](https://github.com/mokly-ai/mokly/commit/61ff707e2348a61e6819a2a49efd69e4a731f08d))
* **app:** repair three small faults of the cloud settings ([#555](https://github.com/mokly-ai/mokly/issues/555)) ([8b06501](https://github.com/mokly-ai/mokly/commit/8b0650180a83c9af98820c30e735438f8f46fdee))
* **app:** send the files of a message that waited for a day ([#456](https://github.com/mokly-ai/mokly/issues/456)) ([77dc21a](https://github.com/mokly-ai/mokly/commit/77dc21a4f8ab25d975f4a7ab91ca277fddc31890))
* **billing:** read from the API whether overage reached the limit ([#561](https://github.com/mokly-ai/mokly/issues/561)) ([09ab15e](https://github.com/mokly-ai/mokly/commit/09ab15e7e17a18f0a276bcb8d181496c4ebd3365))
* **frame:** clip and scroll at the client area of transformed boxes ([#508](https://github.com/mokly-ai/mokly/issues/508)) ([80e007a](https://github.com/mokly-ai/mokly/commit/80e007ac9d2307f41f6c3306cdf6ffdd5b3542f2))
* **frame:** scroll exactly in fractional containers and report changes after errors ([#516](https://github.com/mokly-ai/mokly/issues/516)) ([ebad252](https://github.com/mokly-ai/mokly/commit/ebad2528e71b366ee313d40ba9f2726b57c4bb42))
* **frame:** show the near end of a target larger than its container ([#511](https://github.com/mokly-ai/mokly/issues/511)) ([87b957b](https://github.com/mokly-ai/mokly/commit/87b957b5b9e61edd81545a3118a036182a5a9e6d))
* **ui:** draw no focus outline around the main region ([#477](https://github.com/mokly-ai/mokly/issues/477)) ([8909dcb](https://github.com/mokly-ai/mokly/commit/8909dcbb9ec8b6b846e3319512293edea937059b))
* **viewer:** ask a host detail source once under StrictMode ([#558](https://github.com/mokly-ai/mokly/issues/558)) ([eb803d7](https://github.com/mokly-ai/mokly/commit/eb803d7d06579def17d6b4700af9d6ea3357894b))
* **viewer:** end an element scroll at a newer call between its steps ([#488](https://github.com/mokly-ai/mokly/issues/488)) ([17da394](https://github.com/mokly-ai/mokly/commit/17da394bcdb957fa3a184374ad65ef55a831530a))
* **viewer:** hide a retargeted marker until it is placed, and draw the pill's press in its frame ([#559](https://github.com/mokly-ai/mokly/issues/559)) ([864ac0b](https://github.com/mokly-ai/mokly/commit/864ac0bcdd2e1ca90d7fb2be7695eb0873859c4f))
* **viewer:** reject an element scroll with its own failed list ([#483](https://github.com/mokly-ai/mokly/issues/483)) ([2cfd657](https://github.com/mokly-ai/mokly/commit/2cfd6570d199e2fd95183b6cdbce069e48deb6e1))
* **viewer:** repair four small faults of the viewer ([#550](https://github.com/mokly-ai/mokly/issues/550)) ([db3b187](https://github.com/mokly-ai/mokly/commit/db3b1879d1b64aec41f09bc17f02d33a63b5aa0c))

## [0.13.0](https://github.com/mokly-ai/mokly/compare/desktop-v0.12.0...desktop-v0.13.0) (2026-12-30)


### ⚠ BREAKING CHANGES

* **viewer:** `CompareModes` of `@mokly/ui/compare-modes` no longer takes `frame`, `frames`, `frameHref`, and `onFrame`, and `CompareFrame` is gone. Side by side shows a pair for every shown frame.
* **viewer:** `panelTab` and `onPanelTabChange` of `MoklyViewer` no longer take or give `"changes"`. Use `"browse"`. `@mokly/ui/changes-panel` and `@mokly/ui/compared-rail` are gone. Use `@mokly/ui/changes-section`.
* **viewer:** `g` opens the Changes tab in place of `c`. The viewer leaves out a host key named `g`, and `c` is free for a host.
* **ui:** AgentStartSteps requires words, the word of each state. The Step and StepState types of @mokly/ui/step-list replace AgentStartStep and AgentStepState.
* **app:** @mokly/ui removes AgentPopoverStatus and the popover prop of AgentComposer. They drew only the "Coming soon" popover, which the file picker replaces.

### Features

* **app:** attach files to a message to the agent ([#187](https://github.com/mokly-ai/mokly/issues/187)) ([4928b9b](https://github.com/mokly-ai/mokly/commit/4928b9b7392c8120c258e3bd979499b0a2f33386))
* **app:** draw History as an icon with a key tooltip ([#171](https://github.com/mokly-ai/mokly/issues/171)) ([43934bf](https://github.com/mokly-ai/mokly/commit/43934bff5bacee23c18ec02eb134d8df83c08408))
* **app:** introduce threads, named pieces of work on a branch ([#388](https://github.com/mokly-ai/mokly/issues/388)) ([e46e61a](https://github.com/mokly-ai/mokly/commit/e46e61a70b4554135599ed15cca85c1afc93d40d))
* **app:** keep the project list current in the background ([#157](https://github.com/mokly-ai/mokly/issues/157)) ([e730447](https://github.com/mokly-ai/mokly/commit/e730447ba380f47e8a96260e06084c3416255c60))
* **app:** put ~ before a screen and escape each branch in the path ([#153](https://github.com/mokly-ai/mokly/issues/153)) ([28c3448](https://github.com/mokly-ai/mokly/commit/28c34481013c2e13f05612291357a739260c38d0))
* **cloud:** color the operator's notice and let it stay open ([#188](https://github.com/mokly-ai/mokly/issues/188)) ([9522bf9](https://github.com/mokly-ai/mokly/commit/9522bf90e72984e0ec8878a3554e64406a1fc5c4))
* **palette:** give the light theme the neutral greys of the dark theme ([#164](https://github.com/mokly-ai/mokly/issues/164)) ([a1a8fb1](https://github.com/mokly-ai/mokly/commit/a1a8fb1c6071d0aeaface021ba7c8cceaf3c2d06))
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
* **app:** check live access again when an offline link returns ([ec38134](https://github.com/mokly-ai/mokly/commit/ec381344c80891dca5bbf5f83d7c3aacb5ef40f8))
* **app:** correct four faults of History, View latest and threads ([#318](https://github.com/mokly-ai/mokly/issues/318)) ([2b0d2b1](https://github.com/mokly-ai/mokly/commit/2b0d2b177d867fdfee6799efc8ff0397aa6ed7e7))
* **app:** correct three rare faults of Follow and the pointer clear ([#316](https://github.com/mokly-ai/mokly/issues/316)) ([637b62d](https://github.com/mokly-ai/mokly/commit/637b62d54a24da740e1bbf3004a9ea9391fce5b8))
* **app:** draw the viewer pill's hover and focus in its own shape ([#182](https://github.com/mokly-ai/mokly/issues/182)) ([f9d0c9a](https://github.com/mokly-ai/mokly/commit/f9d0c9a6281113236a4cf6f77a03e013dbd86540))
* **app:** end the wait after Checkout while a read is pending ([#207](https://github.com/mokly-ai/mokly/issues/207)) ([bc49fb7](https://github.com/mokly-ai/mokly/commit/bc49fb7b0a512e916883f185b090e6d46fafb3b5))
* **app:** follow the project's own branch at an open project address ([#348](https://github.com/mokly-ai/mokly/issues/348)) ([229cb79](https://github.com/mokly-ai/mokly/commit/229cb79af938e82ee27193fccb55e9815502d5ac))
* **app:** hold the card of a refused view sandbox resume ([ec38134](https://github.com/mokly-ai/mokly/commit/ec381344c80891dca5bbf5f83d7c3aacb5ef40f8))
* **app:** keep a Checkout landing with its own workspace ([#357](https://github.com/mokly-ai/mokly/issues/357)) ([a701dc1](https://github.com/mokly-ai/mokly/commit/a701dc1987afc7e6054d004e3fa0f2275bd94f22))
* **app:** keep a reader who left where they went when a start answers ([#347](https://github.com/mokly-ai/mokly/issues/347)) ([45efb24](https://github.com/mokly-ai/mokly/commit/45efb2463b878ffeaa39e2ec3c60641637afcfc7))
* **app:** keep late and failed reads of a settings route in place ([#361](https://github.com/mokly-ai/mokly/issues/361)) ([e6833bc](https://github.com/mokly-ai/mokly/commit/e6833bc33755d777ec995d1d75de4aa76541c6d4))
* **app:** keep newer setup answers and follow an outside upgrade ([#175](https://github.com/mokly-ai/mokly/issues/175)) ([2b7753b](https://github.com/mokly-ai/mokly/commit/2b7753be4475a7ec64f4549a34a37d550db2b0a5))
* **app:** keep the access check of the link's return ([d7a499b](https://github.com/mokly-ai/mokly/commit/d7a499b9ac1148caf8d5d7616797c9af0d4fb1f2))
* **app:** keep the paid state of Billing until a read reports Team ([#351](https://github.com/mokly-ai/mokly/issues/351)) ([ef89855](https://github.com/mokly-ai/mokly/commit/ef8985594364ad83eed53c3c50a957fb5601ae23))
* **app:** keep the search focus, unsent messages and failed feedback ([#251](https://github.com/mokly-ai/mokly/issues/251)) ([bf672b5](https://github.com/mokly-ai/mokly/commit/bf672b535e0a38d5e2d784cbc126578b7e980f90))
* **app:** lay the neutral Overlay scrim behind every dialog and panel ([#159](https://github.com/mokly-ai/mokly/issues/159)) ([ca82286](https://github.com/mokly-ai/mokly/commit/ca82286386be9ef022b46d25d061ac7a1e131c65))
* **app:** let the focused skip link take presses over the viewer's bar ([#404](https://github.com/mokly-ai/mokly/issues/404)) ([3207793](https://github.com/mokly-ai/mokly/commit/3207793ef09df4cc1e57607b0bfe0bb374563454))
* **app:** list a row that moves between two page reads once ([#215](https://github.com/mokly-ai/mokly/issues/215)) ([bd40d5a](https://github.com/mokly-ai/mokly/commit/bd40d5a234e57a3c874078dab2b29afbd6f5c3c9))
* **app:** mark and keep the right row of History ([#322](https://github.com/mokly-ai/mokly/issues/322)) ([7c318a3](https://github.com/mokly-ai/mokly/commit/7c318a36aaf95df8ff4078d0cddb6c9811ff22a0))
* **app:** mark the upload on the screen in History, also a failed one ([#340](https://github.com/mokly-ai/mokly/issues/340)) ([de77b1f](https://github.com/mokly-ai/mokly/commit/de77b1fa79bc7ad511d600cd6338c8953cb034b7))
* **app:** name each fact's control by the fact's label ([#223](https://github.com/mokly-ai/mokly/issues/223)) ([40ba31c](https://github.com/mokly-ai/mokly/commit/40ba31c2ab05fec1db7a9226da72e65597d6f744))
* **app:** name the year of a History date of another year ([#344](https://github.com/mokly-ai/mokly/issues/344)) ([b7d8f22](https://github.com/mokly-ai/mokly/commit/b7d8f2259ff092185dd917f95cbfcfc47638e4b0))
* **app:** offer and open what a project address shows now ([#356](https://github.com/mokly-ai/mokly/issues/356)) ([175e880](https://github.com/mokly-ai/mokly/commit/175e880ae1bf98cba1946c481d2628083a836a59))
* **app:** read the plan again when a setup form's create is refused ([#352](https://github.com/mokly-ai/mokly/issues/352)) ([a24d93e](https://github.com/mokly-ai/mokly/commit/a24d93e8c7cd57e20d16b1fcc8efb905ade831f3))
* **app:** restart stopped live screens only after Try again ([d7a499b](https://github.com/mokly-ai/mokly/commit/d7a499b9ac1148caf8d5d7616797c9af0d4fb1f2))
* **app:** restart stopped live screens only after Try again ([#326](https://github.com/mokly-ai/mokly/issues/326)) ([d7a499b](https://github.com/mokly-ai/mokly/commit/d7a499b9ac1148caf8d5d7616797c9af0d4fb1f2))
* **app:** show a refused resume, reopen live screens on link return ([#320](https://github.com/mokly-ai/mokly/issues/320)) ([ec38134](https://github.com/mokly-ai/mokly/commit/ec381344c80891dca5bbf5f83d7c3aacb5ef40f8))
* **app:** show a refused Start from search as no match ([30661dc](https://github.com/mokly-ai/mokly/commit/30661dc26d9ac10a4954f9c80b42b725f8dcb910))
* **app:** show and hold a pause of agent messages by one newest fact ([#274](https://github.com/mokly-ai/mokly/issues/274)) ([146e1cf](https://github.com/mokly-ai/mokly/commit/146e1cf40d5c46fab990d1b2ae08122ea53959fe))
* **app:** show when a cancelled Team plan ends ([#219](https://github.com/mokly-ai/mokly/issues/219)) ([48d1e62](https://github.com/mokly-ai/mokly/commit/48d1e6258fba0c1d4a45e05c515031e8d307e9a1))
* **app:** start the Start from list on its pick, and end dead retries ([#267](https://github.com/mokly-ai/mokly/issues/267)) ([30661dc](https://github.com/mokly-ai/mokly/commit/30661dc26d9ac10a4954f9c80b42b725f8dcb910))
* **app:** stop Follow on the reader's own page loads ([#345](https://github.com/mokly-ai/mokly/issues/345)) ([2e6ae08](https://github.com/mokly-ai/mokly/commit/2e6ae0837b56311b5cb2599fd05e1be71c45934e))
* **app:** treat live screens as shown once the viewer installs them ([#343](https://github.com/mokly-ai/mokly/issues/343)) ([d3a8bd6](https://github.com/mokly-ai/mokly/commit/d3a8bd6a844f49f3deae0f637d30f30480521af8))
* **desktop:** check the draft and the file set before the first upload ([#172](https://github.com/mokly-ai/mokly/issues/172)) ([14c78f4](https://github.com/mokly-ai/mokly/commit/14c78f4340116555d0a95d1f0dde16a94d70bf40))
* **frame:** keep frame inspection after a cached return ([#408](https://github.com/mokly-ai/mokly/issues/408)) ([bc77b19](https://github.com/mokly-ai/mokly/commit/bc77b19e6b60894f887b7a64d70ab42233da9cd0))
* **frame:** keep the highlight mode through a failed measurement ([#272](https://github.com/mokly-ai/mokly/issues/272)) ([2f2c89f](https://github.com/mokly-ai/mokly/commit/2f2c89f18b9cfaf7e67dc284c7484eb7705ed3f9))
* **frame:** make highlight boxes and scrolls follow what the page shows ([#226](https://github.com/mokly-ai/mokly/issues/226)) ([91ccc4d](https://github.com/mokly-ai/mokly/commit/91ccc4d068e126d6ed5272321b44e9b9c8644734))
* **frame:** read DOM properties past form controls ([#260](https://github.com/mokly-ai/mokly/issues/260)) ([1343ac5](https://github.com/mokly-ai/mokly/commit/1343ac588351e877e1321c5c6b9a6efb528d18d9))
* **frame:** read the preview document past named elements ([#279](https://github.com/mokly-ai/mokly/issues/279)) ([3357e02](https://github.com/mokly-ai/mokly/commit/3357e02c896acbad82bfdf573f24c3e2053fff1b))
* **frame:** treat equivalent key names alike in frames ([5c5a04a](https://github.com/mokly-ai/mokly/commit/5c5a04a35a853757d8dd3274e3df0b2afd8a884b))
* **static:** run the frame probe before the authored head ([#421](https://github.com/mokly-ai/mokly/issues/421)) ([ce2aad3](https://github.com/mokly-ai/mokly/commit/ce2aad34f0f2a0e8fbd9326bbf5ae7aa93b3c2b3))
* **ui:** fit the tag picker and a document in a small viewer ([#423](https://github.com/mokly-ai/mokly/issues/423)) ([425f4d3](https://github.com/mokly-ai/mokly/commit/425f4d3e5c3397099adf56df9046f7816a36a6e6))
* **ui:** follow the Layers row again after a scroll back to its place ([1c27653](https://github.com/mokly-ai/mokly/commit/1c27653da6b5cdbb7bdaba36bbd19b2ebce92e80))
* **ui:** free the page under labels, end hover with its Layers row ([#389](https://github.com/mokly-ai/mokly/issues/389)) ([fcd0ed8](https://github.com/mokly-ai/mokly/commit/fcd0ed89f2db677e9feb28ac60d9cf55a16b3ea9))
* **ui:** keep a reader's strip scroll when tabs leave ([1fb8ff5](https://github.com/mokly-ai/mokly/commit/1fb8ff561fec2e7614ea5d6a08181d94388a6e04))
* **ui:** keep the list role of each list without markers ([#228](https://github.com/mokly-ai/mokly/issues/228)) ([5ef6863](https://github.com/mokly-ai/mokly/commit/5ef6863c2f8855f58e75e04060304ae8f3883286))
* **ui:** keep the list role of the last lists without markers ([23e36c1](https://github.com/mokly-ai/mokly/commit/23e36c144edc7ea9b84d76cee96fc2ff4ce67ab1))
* **ui:** keep the panel's selected tab and its keys in view ([#240](https://github.com/mokly-ai/mokly/issues/240)) ([7308520](https://github.com/mokly-ai/mokly/commit/73085209a80ea3fb2ae2236902ea1907deab2a19))
* **ui:** report the row under the pointer again when the Layers rows change ([fcd0ed8](https://github.com/mokly-ai/mokly/commit/fcd0ed89f2db677e9feb28ac60d9cf55a16b3ea9))
* **viewer:** check each component edit after a publication ([#391](https://github.com/mokly-ai/mokly/issues/391)) ([68c9c85](https://github.com/mokly-ai/mokly/commit/68c9c8579e3f7e891c55ecfd30e1aed95034da50))
* **viewer:** deliver the end of a pick after the viewer's work ([#397](https://github.com/mokly-ai/mokly/issues/397)) ([4eb5f93](https://github.com/mokly-ai/mokly/commit/4eb5f93edd3eaa3d4ef27f544f9c7e6399214297))
* **viewer:** end a highlight or an instance pick when one of its frames leaves ([#273](https://github.com/mokly-ai/mokly/issues/273)) ([7d52d00](https://github.com/mokly-ai/mokly/commit/7d52d0016584bf0cada58b5b0e2bba1b73964bf5))
* **viewer:** end a host pick at another owner through its claim ([#398](https://github.com/mokly-ai/mokly/issues/398)) ([0fc693c](https://github.com/mokly-ai/mokly/commit/0fc693cf4c2d1b91bf80351d9b6520f5796332b6))
* **viewer:** end a lost element highlight while another call is pending ([064db52](https://github.com/mokly-ai/mokly/commit/064db52cebaaebb7605eaa182130c3c592e0713f))
* **viewer:** end a scroll whose frame fails its next list ([#407](https://github.com/mokly-ai/mokly/issues/407)) ([a69fd21](https://github.com/mokly-ai/mokly/commit/a69fd2140ff7581d6bc32832fe63ebd883f8bf9f))
* **viewer:** fail only the elements that pass a frame's box limit ([#382](https://github.com/mokly-ai/mokly/issues/382)) ([1612d9a](https://github.com/mokly-ai/mokly/commit/1612d9a111f29e13de508fb71d3656b8ae5493be))
* **viewer:** fix four defects of highlights, hover tags, and markers ([#150](https://github.com/mokly-ai/mokly/issues/150)) ([064db52](https://github.com/mokly-ai/mokly/commit/064db52cebaaebb7605eaa182130c3c592e0713f))
* **viewer:** give picks and highlights one end at a replaced frame ([#319](https://github.com/mokly-ai/mokly/issues/319)) ([074693a](https://github.com/mokly-ai/mokly/commit/074693a4e30c9f9fab4571dc856772db8034313d))
* **viewer:** give the frame modes of inspection one owner ([#393](https://github.com/mokly-ai/mokly/issues/393)) ([296e181](https://github.com/mokly-ai/mokly/commit/296e181e197b3f80b7f6d6ce63d693fc5d1053dd))
* **viewer:** keep a dragged pointer and draw late highlight frames ([#211](https://github.com/mokly-ai/mokly/issues/211)) ([f20b9a5](https://github.com/mokly-ai/mokly/commit/f20b9a52a554b4e28ac7a933f58b5e7d938ddf4e))
* **viewer:** keep a dragged pointer beside a clipped frame edge ([2ff55a0](https://github.com/mokly-ai/mokly/commit/2ff55a0442a61b5802e12dea4ae1e51bf6847a2b))
* **viewer:** keep a gap cursor out of a diagonal frame ([#381](https://github.com/mokly-ai/mokly/issues/381)) ([86d1576](https://github.com/mokly-ai/mokly/commit/86d1576d80b1161497df5988d484fc780d582aca))
* **viewer:** keep a waiting highlight and a pick through unrelated work ([#327](https://github.com/mokly-ai/mokly/issues/327)) ([c646564](https://github.com/mokly-ai/mokly/commit/c646564db98a9163a8f75ed4b168636d346d17dc))
* **viewer:** keep an element highlight through a failed measurement ([064db52](https://github.com/mokly-ai/mokly/commit/064db52cebaaebb7605eaa182130c3c592e0713f))
* **viewer:** keep browser keys working inside previews ([#249](https://github.com/mokly-ai/mokly/issues/249)) ([5c5a04a](https://github.com/mokly-ai/mokly/commit/5c5a04a35a853757d8dd3274e3df0b2afd8a884b))
* **viewer:** keep focus, Fit, the skip link and host links in place ([#254](https://github.com/mokly-ai/mokly/issues/254)) ([8267038](https://github.com/mokly-ai/mokly/commit/8267038e6d1d37d2a63e5fe9043e33a416f9b23b))
* **viewer:** keep the edits of a page while its file loads again ([#403](https://github.com/mokly-ai/mokly/issues/403)) ([b8d0354](https://github.com/mokly-ai/mokly/commit/b8d03548dc9504e3406518d9a9fe4d669944ecec))
* **viewer:** keep the host's page still when the catalogue scrolls ([#245](https://github.com/mokly-ai/mokly/issues/245)) ([409ab8e](https://github.com/mokly-ai/mokly/commit/409ab8ea54fc7a73e01f1b17dbdd4c3e4506ca7e))
* **viewer:** keep the host's stage view, so mutual Follow stands still ([#360](https://github.com/mokly-ai/mokly/issues/360)) ([22fc3ad](https://github.com/mokly-ai/mokly/commit/22fc3adc3c48305d2cfe3eacf00d93f10cbe4b9a))
* **viewer:** let an entry that the host opens at once win over a folder press ([409ab8e](https://github.com/mokly-ai/mokly/commit/409ab8ea54fc7a73e01f1b17dbdd4c3e4506ca7e))
* **viewer:** make element markers unavailable when a list fails ([064db52](https://github.com/mokly-ai/mokly/commit/064db52cebaaebb7605eaa182130c3c592e0713f))
* **viewer:** measure a hidden component frame when it first shows ([#222](https://github.com/mokly-ai/mokly/issues/222)) ([574f4f0](https://github.com/mokly-ai/mokly/commit/574f4f02d25353bf6e398f51656e80f76c5c638c))
* **viewer:** measure a new selection while an old read still waits ([#368](https://github.com/mokly-ai/mokly/issues/368)) ([33f0102](https://github.com/mokly-ai/mokly/commit/33f0102148a64fc103fd1020d73b28d3be930f88))
* **viewer:** read compared elements past form controls ([#268](https://github.com/mokly-ai/mokly/issues/268)) ([8a244bb](https://github.com/mokly-ai/mokly/commit/8a244bbd3442aa49566c36595c794dbfd3520bd6))
* **viewer:** read compared pages past named elements ([#288](https://github.com/mokly-ai/mokly/issues/288)) ([ad3f616](https://github.com/mokly-ai/mokly/commit/ad3f6168705929b54563fd868a133fc1a136b2f6))
* **viewer:** read saved and kept props by own name ([#173](https://github.com/mokly-ai/mokly/issues/173)) ([cdfb0a8](https://github.com/mokly-ai/mokly/commit/cdfb0a83e0d8e54bb4d455d46ea81ba0201f4069))
* **viewer:** recover Props after a failed load and a new required prop ([#396](https://github.com/mokly-ai/mokly/issues/396)) ([6bd6e31](https://github.com/mokly-ai/mokly/commit/6bd6e31bb91d57ae3cc341499f2de5fbfda840b6))
* **viewer:** remove the green tint from the dark preview background ([#158](https://github.com/mokly-ai/mokly/issues/158)) ([fead479](https://github.com/mokly-ai/mokly/commit/fead4790f4375d000688c46c2dae6126dfb08322))
* **viewer:** report each failed highlight measurement once ([#216](https://github.com/mokly-ai/mokly/issues/216)) ([2ff55a0](https://github.com/mokly-ai/mokly/commit/2ff55a0442a61b5802e12dea4ae1e51bf6847a2b))
* **viewer:** report each failure of an instance highlight once ([#256](https://github.com/mokly-ai/mokly/issues/256)) ([1be22d2](https://github.com/mokly-ai/mokly/commit/1be22d22a555aa32fdd00140fd52a289e88d5c05))
* **viewer:** report failures after a scheduler restart, a refused highlight and a failed pick ([#262](https://github.com/mokly-ai/mokly/issues/262)) ([10757fd](https://github.com/mokly-ai/mokly/commit/10757fdcb0c0e1d479ab66d0bbaaaa514f14af96))
* **viewer:** scroll to the selection when a hidden panel opens ([#227](https://github.com/mokly-ai/mokly/issues/227)) ([f50e111](https://github.com/mokly-ai/mokly/commit/f50e111ee848e9b9fba76773e8237315bde314c5))
* **viewer:** show a new entry in place of an older folder reveal ([409ab8e](https://github.com/mokly-ai/mokly/commit/409ab8ea54fc7a73e01f1b17dbdd4c3e4506ca7e))
* **viewer:** show an input for an unset prop that becomes required ([6bd6e31](https://github.com/mokly-ai/mokly/commit/6bd6e31bb91d57ae3cc341499f2de5fbfda840b6))
* **viewer:** show no error when a load ends a mount early ([#375](https://github.com/mokly-ai/mokly/issues/375)) ([4964fb5](https://github.com/mokly-ai/mokly/commit/4964fb5e51452b98fc5b09554fe045def9f391ec))
* **viewer:** show no page that a hidden frame loaded unseen ([#374](https://github.com/mokly-ai/mokly/issues/374)) ([819d646](https://github.com/mokly-ai/mokly/commit/819d646ae23eeaeb45ac063fb6755aa1c3fe7716))
* **viewer:** show the current row when the phone catalogue opens ([#237](https://github.com/mokly-ai/mokly/issues/237)) ([1c27653](https://github.com/mokly-ai/mokly/commit/1c27653da6b5cdbb7bdaba36bbd19b2ebce92e80))
* **viewer:** show true values for a prop named like toString ([#166](https://github.com/mokly-ai/mokly/issues/166)) ([cffbc45](https://github.com/mokly-ai/mokly/commit/cffbc45164d75d30a317217e0c2dfb4a2dfcc734))
* **viewer:** start an element pick on the frames that can take it ([#383](https://github.com/mokly-ai/mokly/issues/383)) ([b998724](https://github.com/mokly-ai/mokly/commit/b9987240ae40684656d45a369ede10d620706f53))
* **viewer:** tell a host when the reader returns to the tab it holds ([#244](https://github.com/mokly-ai/mokly/issues/244)) ([1fb8ff5](https://github.com/mokly-ai/mokly/commit/1fb8ff561fec2e7614ea5d6a08181d94388a6e04))
* **viewer:** wrap an hour-long build time on a narrow card ([#270](https://github.com/mokly-ai/mokly/issues/270)) ([09deb2a](https://github.com/mokly-ai/mokly/commit/09deb2a7da399917a1c0d4527256606b8fac854d))
* **viewer:** wrap long names in Inspect, pan after a label read ([#323](https://github.com/mokly-ai/mokly/issues/323)) ([34f8197](https://github.com/mokly-ai/mokly/commit/34f81977c1906a906a1b6291f757eb46b46cbaef))


### Performance Improvements

* **frame:** make the first click on a large page about twice as fast ([#242](https://github.com/mokly-ai/mokly/issues/242)) ([604792b](https://github.com/mokly-ai/mokly/commit/604792b2ac74c0b4a07c97c4bb709c52133a3d33))
* **viewer:** measure a frame once for all outlines of other readers ([#252](https://github.com/mokly-ai/mokly/issues/252)) ([d079d8f](https://github.com/mokly-ai/mokly/commit/d079d8fc8606da38c623f822895442b0ed308a55))

## [0.12.0](https://github.com/mokly-ai/mokly/compare/desktop-v0.11.0...desktop-v0.12.0) (2026-12-24)


### ⚠ BREAKING CHANGES

* **viewer:** the frame probe speaks wire version 10, whose canvas-key event carries the keydown fields. @mokly/ui/canvas-stage no longer exports canvasKeyCommand or CanvasKeyEvent, and CanvasStageHandle requires zoomToBox, holdHand and releaseHand. The upgrade guide has the steps.
* **viewer:** LayersTree of @mokly/ui takes count in place of frame, LayersTreeHead gives usage as waiting or unavailable, LayersUsageLine is removed, and a selected frame of InspectSelection gives its entry and its frame label. The upgrade guide has the steps.

### Features

* **agent-sessions:** add the removal causes of a paused branch sandbox ([#125](https://github.com/mokly-ai/mokly/issues/125)) ([990a156](https://github.com/mokly-ai/mokly/commit/990a156bda82c42be31622e8bce8a2edfa7d88a1))
* **app:** discuss screens in a Comments tab of the viewer ([#116](https://github.com/mokly-ai/mokly/issues/116)) ([314cca5](https://github.com/mokly-ai/mokly/commit/314cca5133c4572047ff30f65c58615484bb5765))
* **app:** name the branch and the screen in the viewer's path ([#129](https://github.com/mokly-ai/mokly/issues/129)) ([297c0f4](https://github.com/mokly-ai/mokly/commit/297c0f4aaa13d39e74e66b55a606dfb3470450cc))
* **app:** send feedback from the command palette ([#118](https://github.com/mokly-ai/mokly/issues/118)) ([64f8133](https://github.com/mokly-ai/mokly/commit/64f8133bb7d83feef83c0c2d702ca90cfdaa7f79))
* **app:** show the branch's cloud machine in the viewer's bar ([#142](https://github.com/mokly-ai/mokly/issues/142)) ([62559e9](https://github.com/mokly-ai/mokly/commit/62559e94f25761400f24efb7b7ed91b6c2053855))
* **app:** show the context chip of a message and give the context with each send ([#133](https://github.com/mokly-ai/mokly/issues/133)) ([64e1949](https://github.com/mokly-ai/mokly/commit/64e194986b00dd04405a7272a78249034db56878))
* **cloud:** show the operator notice and the two off states ([#106](https://github.com/mokly-ai/mokly/issues/106)) ([1ea9871](https://github.com/mokly-ai/mokly/commit/1ea9871970ae362ae02a827bc2e61e3db8c5a8a0))
* **site:** add the gallery of public projects ([#152](https://github.com/mokly-ai/mokly/issues/152)) ([3e335c0](https://github.com/mokly-ai/mokly/commit/3e335c02624fae66a57c9995d8e05921f0a6c76a))
* **ui:** draw Collapse all as an icon ([#160](https://github.com/mokly-ai/mokly/issues/160)) ([4c4d28c](https://github.com/mokly-ai/mokly/commit/4c4d28cb62a21b85d16feafc2225f1a857e4d144))
* **viewer:** keyboard shortcuts for the Browse shell ([#69](https://github.com/mokly-ai/mokly/issues/69)) ([5629379](https://github.com/mokly-ai/mokly/commit/56293791ad137053ed8f63c85cb75b851ad0ea26))
* **viewer:** list visible frames in Layers and edit props in place ([#115](https://github.com/mokly-ai/mokly/issues/115)) ([b398e46](https://github.com/mokly-ai/mokly/commit/b398e469820d10126d1b73c057272b5c94ca1920))


### Bug Fixes

* **app:** close the bar's open menu on a press in a preview ([62559e9](https://github.com/mokly-ai/mokly/commit/62559e94f25761400f24efb7b7ed91b6c2053855))
* **app:** keep the steps of a live screens start in order ([62559e9](https://github.com/mokly-ai/mokly/commit/62559e94f25761400f24efb7b7ed91b6c2053855))
* **ui:** keep the panel tabs in place while a tab is hovered ([#156](https://github.com/mokly-ai/mokly/issues/156)) ([5b1bccf](https://github.com/mokly-ai/mokly/commit/5b1bccf9f6716069d69bb7bdc052bec8f7a43170))
* **viewer:** end a catalogue read without its body cancel ([#148](https://github.com/mokly-ai/mokly/issues/148)) ([207019e](https://github.com/mokly-ai/mokly/commit/207019e14fa1104a726f33510bc4ba1091e05d98))
* **viewer:** fix untouched props, retry focus, and evidence cards ([#147](https://github.com/mokly-ai/mokly/issues/147)) ([c1b92a9](https://github.com/mokly-ai/mokly/commit/c1b92a91af6ca3c6ac6b6c5beeef8b1cfa023bab))
* **viewer:** remove comparison details from the Browse tab ([#123](https://github.com/mokly-ai/mokly/issues/123)) ([71b2de6](https://github.com/mokly-ai/mokly/commit/71b2de67ca5311bee628abdb62263d01d41fc7e0))

## [0.11.0](https://github.com/mokly-ai/mokly/compare/desktop-v0.10.0...desktop-v0.11.0) (2026-12-23)


### ⚠ BREAKING CHANGES

* Delete relatedDocs from each entry and each screen variant. Mokly writes entry detail version 6, and the viewer reads only that version. Upgrade the CLI and @mokly/viewer together, and publish each catalogue again from a new commit. Import EntryDetailV6 in place of EntryDetailV5, and remove relatedDocs from DetailMetadata, EntryMetadata, EntryRecord, ManifestComponent and ManifestComponentVariant values. The upgrade guide gives the steps.
* **viewer:** the TopBar of @mokly/ui takes no search. Pass the search record to CatalogueNavigation instead.
* **viewer:** move Used by to Browse and take Props out of Inspect ([#104](https://github.com/mokly-ai/mokly/issues/104))

### Features

* **agents:** let the Agent tab work on the branch that it shows ([#107](https://github.com/mokly-ai/mokly/issues/107)) ([e1e101b](https://github.com/mokly-ai/mokly/commit/e1e101b6edafca05d65369c596f87d03603d8335))
* **app:** open a public project's viewer without a sign-in ([#114](https://github.com/mokly-ai/mokly/issues/114)) ([712ed0e](https://github.com/mokly-ai/mokly/commit/712ed0e3e3da62d9cae286d857e49be7cea7269b))
* remove related docs from entries and Details ([#99](https://github.com/mokly-ai/mokly/issues/99)) ([5656fc3](https://github.com/mokly-ai/mokly/commit/5656fc30f84189bed0383966fa420f35c3a33905))
* **viewer:** drop three repeated rows from the Browse tab ([#100](https://github.com/mokly-ai/mokly/issues/100)) ([e8840ca](https://github.com/mokly-ai/mokly/commit/e8840ca46b127afbb8a0d71d2df01710d42f7c06))
* **viewer:** hold Markdown documents fixed and scroll them with the wheel ([#98](https://github.com/mokly-ai/mokly/issues/98)) ([99747db](https://github.com/mokly-ai/mokly/commit/99747db9398f425a041d5a67e9cb1825ea991de8))
* **viewer:** move the search from the top bar into the catalogue ([#101](https://github.com/mokly-ai/mokly/issues/101)) ([3114b1e](https://github.com/mokly-ai/mokly/commit/3114b1e265bef179a7f12847b29cd6021cdeb818))
* **viewer:** move Used by to Browse and take Props out of Inspect ([#104](https://github.com/mokly-ai/mokly/issues/104)) ([e69d766](https://github.com/mokly-ai/mokly/commit/e69d766dffdabedd8d90bdae9816bca78c78074a))


### Bug Fixes

* **app:** keep a project address in the address bar ([#96](https://github.com/mokly-ai/mokly/issues/96)) ([423c06b](https://github.com/mokly-ai/mokly/commit/423c06b33b7476da474e418e12a5993433172a43))
* **app:** keep an open viewer when the configuration answer comes late ([#109](https://github.com/mokly-ai/mokly/issues/109)) ([d20d99c](https://github.com/mokly-ai/mokly/commit/d20d99c5101d3ddad6fefd33c8197887399df620))
* **app:** show the last branches at once when the palette opens again ([#103](https://github.com/mokly-ai/mokly/issues/103)) ([41e4411](https://github.com/mokly-ai/mokly/commit/41e4411a054d4b89db60dbc9d302a5f9ad71bf71))
* **desktop:** evaluate in the packaged app only after its page loads ([#111](https://github.com/mokly-ai/mokly/issues/111)) ([37d1b73](https://github.com/mokly-ai/mokly/commit/37d1b736686b8effbf20270874a91efc85f7e9c7))
* **ui:** keep trackpad swipes on the canvas after it moves a frame under the pointer ([#110](https://github.com/mokly-ai/mokly/issues/110)) ([137cb2c](https://github.com/mokly-ai/mokly/commit/137cb2c06f59594d9c0b865d012cd0d4ff666d56))

## [0.10.0](https://github.com/mokly-ai/mokly/compare/desktop-v0.9.0...desktop-v0.10.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **viewer:** `ElementRef` of `@mokly/viewer` has no `position`. Remove each read of the field, and remove it from each `ElementRef` that you write. The viewer ignores the `position` of a stored reference and matches the reference by the rules of this release. A guess scores only the element's details and its path, so among equal siblings an element whose own text changed can be `unavailable` where 0.30.0 gave a guess.

### Features

* **agents:** attach files to messages to the agent ([#70](https://github.com/mokly-ai/mokly/issues/70)) ([21e32a0](https://github.com/mokly-ai/mokly/commit/21e32a00c0645f4b60f06bb8ec6c08429a887959))
* **app:** show Working in the agent chat while the sandbox starts ([#80](https://github.com/mokly-ai/mokly/issues/80)) ([4ba5cbe](https://github.com/mokly-ai/mokly/commit/4ba5cbe814a9e49e04776844518b3c553726b7fe))
* **viewer:** add the command palette to the hosted viewer ([#66](https://github.com/mokly-ai/mokly/issues/66)) ([b0e7e0e](https://github.com/mokly-ai/mokly/commit/b0e7e0e3f81ffa0ba8de222b72f75ec0af303607))
* **viewer:** describe an element without its position ([#47](https://github.com/mokly-ai/mokly/issues/47)) ([98eea6f](https://github.com/mokly-ai/mokly/commit/98eea6f002f8e41c9ee9af0498ef2648c3e48c4d))
* **viewer:** report why a marker is unavailable ([#95](https://github.com/mokly-ai/mokly/issues/95)) ([dbfdf1e](https://github.com/mokly-ai/mokly/commit/dbfdf1eb7c5d72de7f8a01072940562f711d259d))
* **viewer:** show the publication of a commit from any branch ([#87](https://github.com/mokly-ai/mokly/issues/87)) ([a15ae74](https://github.com/mokly-ai/mokly/commit/a15ae74ca0c2128719005038e75b3f29755eeaee))


### Bug Fixes

* **app:** keep a branch address on its branch, not on a commit ([#84](https://github.com/mokly-ai/mokly/issues/84)) ([bbe95d7](https://github.com/mokly-ai/mokly/commit/bbe95d7f90ed1eaa3f4f1595fe1f6df74e8bd88b))
* **app:** remove the Changes badge from the viewer's top bar ([#89](https://github.com/mokly-ai/mokly/issues/89)) ([26a472b](https://github.com/mokly-ai/mokly/commit/26a472b087a326ec5cd293900fccab7672a14f4c))
* **app:** stop leaving the focus ring on the bar after an overlay ([#88](https://github.com/mokly-ai/mokly/issues/88)) ([b22eef6](https://github.com/mokly-ai/mokly/commit/b22eef651238e074446933ba9ebf9fa94b15c20f))
* **frame:** report canvas wheel, pinch and scroll in every animation frame ([#81](https://github.com/mokly-ai/mokly/issues/81)) ([60a00c2](https://github.com/mokly-ai/mokly/commit/60a00c279054f1afabb42ddfc9054ddc5005e7c6))
* **viewer:** open each cross-origin frame at the address of its mount ([#79](https://github.com/mokly-ai/mokly/issues/79)) ([af306fe](https://github.com/mokly-ai/mokly/commit/af306fe2a9147fa5a53acf47d2e4af99eb9726b8))
* **viewer:** read stored targets once and keep the markers of current frames ([#90](https://github.com/mokly-ai/mokly/issues/90)) ([b201cf2](https://github.com/mokly-ai/mokly/commit/b201cf24fb6772cdb6a2f0410abc46760332744d))
* **viewer:** show the pointer on palette rows that choose ([#97](https://github.com/mokly-ai/mokly/issues/97)) ([855b26a](https://github.com/mokly-ai/mokly/commit/855b26a49f94e2a5f67833d516acfb353f96b280))

## [0.9.0](https://github.com/mokly-ai/mokly/compare/desktop-v0.8.0...desktop-v0.9.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* the build failure cause list of the API no longer holds `unsupported-lockfile`.

### Features

* **agent:** draw the agent's reply as Markdown ([#71](https://github.com/mokly-ai/mokly/issues/71)) ([d392457](https://github.com/mokly-ai/mokly/commit/d392457767e78d0794b3ae7b2f09002cde007b6a))
* **app:** add a static Pages build of the web app export ([#33](https://github.com/mokly-ai/mokly/issues/33)) ([7e912ea](https://github.com/mokly-ai/mokly/commit/7e912eabcfd5b087171d8e8e91d5383eda0b1346))
* **cloud:** name agent branches from the first message ([#59](https://github.com/mokly-ai/mokly/issues/59)) ([1eddca1](https://github.com/mokly-ai/mokly/commit/1eddca157c64be4a8bcaadc472c4f41f057f9cb5))
* **cloud:** show live view sandboxes in place of the empty stage, and link references, not publications ([#67](https://github.com/mokly-ai/mokly/issues/67)) ([bebd8b0](https://github.com/mokly-ai/mokly/commit/bebd8b06a856779033baf705b1d0e8b14401b842))
* support Bun repositories in base installs and cloud builds ([#53](https://github.com/mokly-ai/mokly/issues/53)) ([5daaade](https://github.com/mokly-ai/mokly/commit/5daaadec318c4f8064402bab3b55448cfc755a49))
* **viewer:** open only the sections when the catalogue first loads ([#52](https://github.com/mokly-ai/mokly/issues/52)) ([cc94eaf](https://github.com/mokly-ai/mokly/commit/cc94eaff53fb198f4379f4a77252f9d592078331))


### Bug Fixes

* **app:** turn the Agent tab's running glyph ([#56](https://github.com/mokly-ai/mokly/issues/56)) ([2206516](https://github.com/mokly-ai/mokly/commit/2206516a39b9d25eac89c7f43314436d2a2240a8))
* **viewer:** give the current panel row a neutral fill ([#51](https://github.com/mokly-ai/mokly/issues/51)) ([519dbef](https://github.com/mokly-ai/mokly/commit/519dbefcac67453120b309adfa0979d93760b282))
* **viewer:** keep the Browse selection on a click under Changes ([#63](https://github.com/mokly-ai/mokly/issues/63)) ([6d12f27](https://github.com/mokly-ai/mokly/commit/6d12f27b7362b4fa9da4b3dde3a628dc624a0c5b))
* **viewer:** stop rendering the whole workspace on each canvas pan ([#60](https://github.com/mokly-ai/mokly/issues/60)) ([770f9bb](https://github.com/mokly-ai/mokly/commit/770f9bb0e03da5cb8f8bad1265c2e9833deda828))

## [0.8.0](https://github.com/mokly-ai/mokly/compare/desktop-v0.7.0...desktop-v0.8.0) (2026-12-18)


### ⚠ BREAKING CHANGES

* **viewer:** `ViewerHostTab.width` is removed. A host tab keeps the right panel's shared width. `EmbeddedLayout` no longer takes `panelWidth`.

### Features

* **app:** choose the config path from a select with Custom path ([#15](https://github.com/mokly-ai/mokly/issues/15)) ([436b79a](https://github.com/mokly-ai/mokly/commit/436b79ab21e7e4d1099f3b7d546c7d6e832562d0))
* **app:** send the composer's message on Enter ([#13](https://github.com/mokly-ai/mokly/issues/13)) ([0f09889](https://github.com/mokly-ai/mokly/commit/0f09889a22e91b5c992342552a226e67a3bdb181))
* redesign the Members pane as one list with row menus ([#26](https://github.com/mokly-ai/mokly/issues/26)) ([ef168e6](https://github.com/mokly-ai/mokly/commit/ef168e68d051da44956755c02f805854971eee9c))
* **ui:** fold a long entry description to three lines ([#21](https://github.com/mokly-ai/mokly/issues/21)) ([7bb0844](https://github.com/mokly-ai/mokly/commit/7bb0844ea7b3568360151873cdb013d98dce4ff6))
* **ui:** let the Layers tree take its whole share, one half at first ([#30](https://github.com/mokly-ai/mokly/issues/30)) ([7602fb0](https://github.com/mokly-ai/mokly/commit/7602fb0cd9cc38ac65cd44013717525eb15ede96))
* **ui:** put the branch line's commits on the start branch's row ([#16](https://github.com/mokly-ai/mokly/issues/16)) ([f5629d2](https://github.com/mokly-ai/mokly/commit/f5629d295904b655528ba33857c64acc26050f4f))
* **viewer:** share one right panel width and separator across all tabs ([#14](https://github.com/mokly-ai/mokly/issues/14)) ([7b85bdd](https://github.com/mokly-ai/mokly/commit/7b85bddf49910de96972a420cb2c668789e73147))


### Bug Fixes

* **tokens:** draw the focus indicator in the accent ink ([#18](https://github.com/mokly-ai/mokly/issues/18)) ([223f9a9](https://github.com/mokly-ai/mokly/commit/223f9a9335901a46b1746f6792fad61317357436))
* **ui:** align Inspect metadata labels to the top of their values ([#22](https://github.com/mokly-ai/mokly/issues/22)) ([bf107c7](https://github.com/mokly-ai/mokly/commit/bf107c7c4c243d462026b3a19dd281ac0616a612))

## [0.7.0](https://github.com/mokly-ai/mokly/compare/desktop-v0.6.0...desktop-v0.7.0) (2026-12-15)


### Documentation

* **desktop:** point the old release links at the private history ([#5](https://github.com/mokly-ai/mokly/issues/5)) ([48f9a9b](https://github.com/mokly-ai/mokly/commit/48f9a9b6f60317518556a1c97cb2266d2c571384))

## 0.6.0 (2026-12-10)


### ⚠ BREAKING CHANGES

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

* **app:** add Create workspace to the viewer and a way back ([#686](https://github.com/mokly-ai/mokly-cloud/issues/686)) ([5ce5d15](https://github.com/mokly-ai/mokly-cloud/commit/5ce5d15617f99f1aff4b3f666d59fc08c24f76b0))
* **app:** add key hints and an active row to the branch switcher ([#707](https://github.com/mokly-ai/mokly-cloud/issues/707)) ([812769a](https://github.com/mokly-ai/mokly-cloud/commit/812769a9922ffcf375d1ee876fbcac8edcd3da32))
* **cloud:** add the live channel and live build updates ([#704](https://github.com/mokly-ai/mokly-cloud/issues/704)) ([e3f3c91](https://github.com/mokly-ai/mokly-cloud/commit/e3f3c91a1d3eb7d0c5541fb221ea40b0e13d9950))
* **connect:** mokly connect and the cloud link host ([#750](https://github.com/mokly-ai/mokly-cloud/issues/750)) ([50a48cb](https://github.com/mokly-ai/mokly-cloud/commit/50a48cbc5c31f221154fe6f138707520278ec88f))
* element inspection in the viewer and the core ([f3dadba](https://github.com/mokly-ai/mokly-cloud/commit/f3dadbacbbc8c6b88fbd9037ff2fdaf3004f2b34))
* one mockup catalogue with a cloud part and a design part ([#791](https://github.com/mokly-ai/mokly-cloud/issues/791)) ([90fe409](https://github.com/mokly-ai/mokly-cloud/commit/90fe4090f89e3d1e1e806a3662ade282c721adb1))
* **serve:** answer the build state of Serve at mokly-viewer/build.json ([#813](https://github.com/mokly-ai/mokly-cloud/issues/813)) ([37ad616](https://github.com/mokly-ai/mokly-cloud/commit/37ad6166f7e2da3e3303fd29bf6b9c2b66a48c3d))
* smaller catalogue JSON with index 11 and entry detail 5 ([#832](https://github.com/mokly-ai/mokly-cloud/issues/832)) ([ff92830](https://github.com/mokly-ai/mokly-cloud/commit/ff92830836ad35d00c06ee3ee464e7f2b42ef224))
* **storybook:** support Storybook projects and the Vite adapter ([#664](https://github.com/mokly-ai/mokly-cloud/issues/664)) ([e7631be](https://github.com/mokly-ai/mokly-cloud/commit/e7631becff6bceedc0b64a2a218b4523b9e402fc))
* **ui:** draw each comparison evidence file as a card ([#714](https://github.com/mokly-ai/mokly-cloud/issues/714)) ([a1c740c](https://github.com/mokly-ai/mokly-cloud/commit/a1c740caaa9ce66047d5225fd777597fd4d1e846))
* **viewer:** dim the canvas frames that are not active ([#825](https://github.com/mokly-ai/mokly-cloud/issues/825)) ([8605688](https://github.com/mokly-ai/mokly-cloud/commit/8605688267fdabba8dde98cb5fee6621b47278b8))
* **viewer:** keep the canvas view across entries of the same layout ([#691](https://github.com/mokly-ai/mokly-cloud/issues/691)) ([34d63bc](https://github.com/mokly-ai/mokly-cloud/commit/34d63bcf64feb2b67bcecd0064d745a50b73c221))
* **viewer:** show how long a build ran on its card ([#694](https://github.com/mokly-ai/mokly-cloud/issues/694)) ([9feb888](https://github.com/mokly-ai/mokly-cloud/commit/9feb888ea08ce43e697b60a621683ed709671e06))


### Bug Fixes

* **cloud:** reopen a refused live socket only after a project read ([#719](https://github.com/mokly-ai/mokly-cloud/issues/719)) ([49a2337](https://github.com/mokly-ai/mokly-cloud/commit/49a2337066b3d479f12334dff3e3f75e2ef828a0))
* **ui:** let the whole viewer top bar move the Mac window ([#692](https://github.com/mokly-ai/mokly-cloud/issues/692)) ([8e8b3d0](https://github.com/mokly-ai/mokly-cloud/commit/8e8b3d08b91f2374ec895dd2b8f24288cc4f6fe8))
* **viewer:** zoom the canvas, not the page, for a pinch over the chrome ([#763](https://github.com/mokly-ai/mokly-cloud/issues/763)) ([0a83e6a](https://github.com/mokly-ai/mokly-cloud/commit/0a83e6a0a28bf9e3ff2935b168ec20639ec5de8d))

## 0.5.0 (2026-12-03)


### ⚠ BREAKING CHANGES

* keep screen index folders as folders and list no variants in nav ([#646](https://github.com/mokly-ai/mokly-cloud/issues/646))
* **viewer:** the frame probe wire moves to version 5. A host that speaks only version 4 no longer mounts pages that this release builds. listenForCanvasInput now returns an object with dispose and scroll.

### Features

* **catalogue:** serve the cloud's own frame probe to every publication ([#677](https://github.com/mokly-ai/mokly-cloud/issues/677)) ([4db352f](https://github.com/mokly-ai/mokly-cloud/commit/4db352f823d0889859ccfe2434fd04dae9e99c9a))
* keep screen index folders as folders and list no variants in nav ([#646](https://github.com/mokly-ai/mokly-cloud/issues/646)) ([a52bb07](https://github.com/mokly-ai/mokly-cloud/commit/a52bb078a337037d809331af1c27d78e41d989ab))
* show progress in build and publish output and cloud build logs ([#647](https://github.com/mokly-ai/mokly-cloud/issues/647)) ([cb60de0](https://github.com/mokly-ai/mokly-cloud/commit/cb60de072229c233bb982c72ce14054abb31ae5d))
* **site:** send signed-in readers from the home to the dashboard ([#663](https://github.com/mokly-ai/mokly-cloud/issues/663)) ([7a13a47](https://github.com/mokly-ai/mokly-cloud/commit/7a13a47f403e0aaa9c44e8bfb3de8c6c6722bca0))
* **static:** write comparison copies by reference ([#667](https://github.com/mokly-ai/mokly-cloud/issues/667)) ([deb0bcc](https://github.com/mokly-ai/mokly-cloud/commit/deb0bcc133ed55ec72a9b37906b51bd0a0852077))
* **viewer:** pan the canvas over frames that are not active ([#642](https://github.com/mokly-ai/mokly-cloud/issues/642)) ([30f5f86](https://github.com/mokly-ai/mokly-cloud/commit/30f5f86d77245d820144309255b495c2fd0845e8))

## 0.4.1 (2026-12-01)


### Bug Fixes

* **frame:** mount screen frames in hosts on their own scheme ([#633](https://github.com/mokly-ai/mokly-cloud/issues/633)) ([b267fde](https://github.com/mokly-ai/mokly-cloud/commit/b267fde0e90c0e567d184667d1ae65ca1b4f2b01))
* **viewer:** keep the page in place when Inspect reveals Selection ([#627](https://github.com/mokly-ai/mokly-cloud/issues/627)) ([2b77e61](https://github.com/mokly-ai/mokly-cloud/commit/2b77e612cb08a033c2620f711f2f7b37b767f01b))


### Performance Improvements

* **frame:** stop large published pages from hanging the frame probe ([#634](https://github.com/mokly-ai/mokly-cloud/issues/634)) ([ab5d858](https://github.com/mokly-ai/mokly-cloud/commit/ab5d858c42825f266af44301bc8296aba6228038))

## 0.4.0 (2026-11-30)


### Features

* **cloud:** add npm run dev:cloud to start the local stack ([#530](https://github.com/mokly-ai/mokly-cloud/issues/530)) ([1e63e25](https://github.com/mokly-ai/mokly-cloud/commit/1e63e25a8eec93280a09a5800dd0edf8823627a2))
* **cloud:** give each build attempt thirty minutes ([#616](https://github.com/mokly-ai/mokly-cloud/issues/616)) ([2b6c093](https://github.com/mokly-ai/mokly-cloud/commit/2b6c0933ba2f576a812ba0480444534cc23868da))


### Bug Fixes

* **desktop:** show Check for updates in a Help menu on every platform ([#604](https://github.com/mokly-ai/mokly-cloud/issues/604)) ([716a328](https://github.com/mokly-ai/mokly-cloud/commit/716a3285e47ff1e84a6b5d5f86c9f627237af92d))
* **frame:** name preview pages that an earlier Mokly built ([#602](https://github.com/mokly-ai/mokly-cloud/issues/602)) ([dc1c617](https://github.com/mokly-ai/mokly-cloud/commit/dc1c617cc8080a098867f0644788b8d41d65c2fa))

## 0.3.0 (2026-11-27)


### Features

* **cloud:** make each list row one link or button over the whole row ([#600](https://github.com/mokly-ai/mokly-cloud/issues/600)) ([201b2c3](https://github.com/mokly-ai/mokly-cloud/commit/201b2c3eb9486e431fff4c3829eee63c5b682c1e))
* **preview:** sign in to PR previews with a shared preview password ([#563](https://github.com/mokly-ai/mokly-cloud/issues/563)) ([895ad2d](https://github.com/mokly-ai/mokly-cloud/commit/895ad2d1c60a67118deccdaacc613711261640b2))
* **viewer:** put Workspace settings on the workspace line as a cog ([#577](https://github.com/mokly-ai/mokly-cloud/issues/577)) ([ddda60f](https://github.com/mokly-ai/mokly-cloud/commit/ddda60fad314d02c62739faa9970e6ab0acf5950))


### Bug Fixes

* **app:** keep the viewer mounted when a panel closes ([#522](https://github.com/mokly-ai/mokly-cloud/issues/522)) ([5a9f080](https://github.com/mokly-ai/mokly-cloud/commit/5a9f08007323a70332b9b664eeffbdd57e11e6c6))
* **app:** keep the waiting account placeholder a window drag area ([618153c](https://github.com/mokly-ai/mokly-cloud/commit/618153c0611a39f2dcd35cd4bc40b5bcf093ec2f))
* **app:** let the avatar open the account menu in the Mac app ([#514](https://github.com/mokly-ai/mokly-cloud/issues/514)) ([618153c](https://github.com/mokly-ai/mokly-cloud/commit/618153c0611a39f2dcd35cd4bc40b5bcf093ec2f))
* **site:** start the Copy and search islands on a page that never goes idle ([398cf4c](https://github.com/mokly-ai/mokly-cloud/commit/398cf4c2576f87394f278d09920a4e0a1e555b7c))
* **test:** apply the decisions on the open flaky-test items ([#558](https://github.com/mokly-ai/mokly-cloud/issues/558)) ([a006e6a](https://github.com/mokly-ai/mokly-cloud/commit/a006e6a99e5ec9570f5d12e0092a146b14167657))
* **test:** fix root causes of flaky viewer and browser tests ([#526](https://github.com/mokly-ai/mokly-cloud/issues/526)) ([bde3f11](https://github.com/mokly-ai/mokly-cloud/commit/bde3f11a16e7fb28e17343510742328bde79faaf))
* **test:** remove the sources of three flaky cloud tests ([#521](https://github.com/mokly-ai/mokly-cloud/issues/521)) ([398cf4c](https://github.com/mokly-ai/mokly-cloud/commit/398cf4c2576f87394f278d09920a4e0a1e555b7c))
* **test:** resolve the published CLI install as of its release ([398cf4c](https://github.com/mokly-ai/mokly-cloud/commit/398cf4c2576f87394f278d09920a4e0a1e555b7c))
* **test:** wait for the way back before pressing it ([398cf4c](https://github.com/mokly-ai/mokly-cloud/commit/398cf4c2576f87394f278d09920a4e0a1e555b7c))


### Performance Improvements

* **dev:** skip unchanged builds and unused fixtures in local runs ([#536](https://github.com/mokly-ai/mokly-cloud/issues/536)) ([84d9f85](https://github.com/mokly-ai/mokly-cloud/commit/84d9f85ca890efd4d6adbd16749362009bc2edc1))

## 0.2.0 (2026-11-24)


### ⚠ BREAKING CHANGES

* redesign the site, the viewer and the cloud chrome in Canvas ([#488](https://github.com/mokly-ai/mokly-cloud/issues/488))

### Features

* **app:** draw the publication pill as one Button with a content node ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))
* **desktop:** publish each release as the latest full release ([#496](https://github.com/mokly-ai/mokly-cloud/issues/496)) ([10a30af](https://github.com/mokly-ai/mokly-cloud/commit/10a30afe44f064aef406526c5a5f11640ee367b5))
* **mockups:** name the Desktop viewport in the drawn Share link ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))
* redesign the site, the viewer and the cloud chrome in Canvas ([#488](https://github.com/mokly-ai/mokly-cloud/issues/488)) ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))
* **ui:** add the Swipe mode, the Swipe divider and the side tag of a frame ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))
* **viewer:** add the data and keys of the Changes tab ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))


### Bug Fixes

* **viewer:** hold each version of Side by side in its version's layer ([6d4f4f6](https://github.com/mokly-ai/mokly-cloud/commit/6d4f4f6cf5e2ed8c54fdf5aa9637f1abddad0e1f))


### Performance Improvements

* **viewer:** reuse unchanged data across Serve publications ([#483](https://github.com/mokly-ai/mokly-cloud/issues/483)) ([10800ce](https://github.com/mokly-ai/mokly-cloud/commit/10800cee95451b4da6a584dbef7756cd3cbbfd31))

## 0.1.0 (2026-11-21)


### ⚠ BREAKING CHANGES

* **viewer:** check catalogue content at receiver boundaries ([#285](https://github.com/mokly-ai/mokly-cloud/issues/285))
* **frame:** extract @mokly/frame and @mokly/model from the viewer ([#286](https://github.com/mokly-ai/mokly-cloud/issues/286))
* **viewer:** the in-frame script, its message channel, its wire version, and its page markers are renamed: /mokly-viewer/client/inspector.js becomes /mokly-viewer/client/frame-probe.js, the channel mokly-inspector becomes mokly-frame-probe with wire version 3, and the page markers become template[data-mokly-frame-probe] and data-mokly-frame-probe-link. A page published before this release and a viewer of this release reject each other, so publish each hosted catalogue again with this release.
* The catalogue index is version 9 and the entry detail is version 4. Each index record lists `detailId`. Each detail carries `detailId` and no `deploymentId`, and a removed detail no longer carries `generation`. Static builds write `mokly-viewer/deployment.json`. `@mokly/viewer` exports `EntryDetailV4` instead of `EntryDetailV3`. `readCatalogueIndex` reads version 9 only, and `readEntryDetail` reads version 4 only. Rebuild and republish every catalogue with the matching viewer. Mokly Cloud must accept index version 9.
* keep a component's usage lists in its parent detail ([#223](https://github.com/mokly-ai/mokly-cloud/issues/223))
* catalogue index v8 and upload envelope v3. Viewers, hosts, and receivers that read index v7, review.json, or envelope v2 must upgrade. Mokly Cloud adopts the change in its own repository after the release.
* The `mokly` CLI is a native Rust binary. `@mokly/mokly` selects it from the matching `@mokly/native-{target}` package for Linux x64 or ARM64 with glibc 2.28 or newer, macOS 11.0 or newer on x64 or ARM64, or Windows x64. There is no JavaScript CLI fallback, so keep optional dependencies enabled during installation. Mokly supports Node 22.15.0 and later 22.x releases, and Node 24.0.0 and later except 24.14 through 24.18. Node 23 is not supported. The First Rust Core Release section of `docs/protocol/npm-release-notes-formats.md` gives all upgrade steps.
* Use `serve` to browse with watch enabled by default. Use `build` to validate, render every view, and write a static site. Use `publish` to build a private site and upload it. `check`, `export`, and `review` are removed. Run `mokly build --strict --out {temporary-directory}` to validate, and replace `export --out` with `build --out`. `build --watch` and `serve --build` are removed. Use `serve` for development.
* The configuration is the data-only file `mokly.config.json`, and `--config` names another JSON file. TypeScript and JavaScript configuration, `defineConfig`, `componentStylesheets`, `ModuleResolutionConfig`, `ReviewConfig`, `StylesheetRule`, `WatchAction`, `WatchConfig`, and `WatchRule` are removed. Paths resolve from the configuration file. `$componentStylesheets` is the only stylesheet token. Brace alternatives such as `{a,b}` replace extglob matches. Use the shipped `config.schema.json` for editor checks.
* No command writes generated output into the repository. Remove committed `mokly-generated/` output and `.mokly-cache`. `build` writes `mokly-static/` by default, and Git must ignore it. Comparisons render both sides from sources with the installed Mokly version, and a base whose sources fail current validation makes Changes unavailable. `serve`, `build`, and `publish` accept `--base`. There is no committed baseline. Use `movedFrom` to identify an entry that moved with content changes.
* Every screen and component has its own props and optional variants. `defineScreen` and `defineComponent` use `render(props, context)`. Each export contributes one definition, so array exports fail. A Storybook file contributes one component, with its stories as variants. `argTypes` gives control hints only. `definePage` returns one complete document. Prop schemas use a strict JSON Schema 2020-12 profile with closed objects. `ComponentEntryDefinition`, `ComponentProps`, `ComponentRenderContext`, `ComponentVariant`, `ComponentVariantDefinition`, `RegisteredComponent`, and `RegistryDefinition` are removed.
* `@mokly/viewer/server`, `@mokly/viewer/runtime`, `renderViewer`, shell hydration, and embedded bootstrap data are removed. `MoklyViewer` takes `index` and `detail` sources, and `readCatalogueIndex` and `readEntryDetail` replace `readCatalogue`. Catalogues use index v7 and entry detail v2, review results v8, change snapshots v4, and the live descriptor v3, and each reader accepts one version. `@mokly/viewer/data` exports only the path functions, the directory names, the path and link grammar, and the prop schema validators. Import `ColorScheme`, `Viewport`, `MoklyVersionError`, `resolveInstance`, and `InstanceResolution` from `@mokly/viewer`. The viewer now shares the CLI version. Rebuild every published catalogue. Mokly Cloud resets and republishes with the matching viewer, and the upload exchange stays v1.
* Entry `dependencies`, component `ownedDependencies` and `review.sharedImpact` have no effect. Mokly warns and ignores them, and a `--strict` command fails on these warnings. Delete them, and declare component CSS with the component's `stylesheets` field.
* Generated output uses manifest v10, catalogue read model v6 and review result v7. Rebuild and commit `mokly-generated/` output that 0.14.0 or earlier wrote, and regenerate exports. A comparison base that 0.14.0 or earlier built shows Changes as unavailable until the base includes this version. Hosts that embed the viewer need `@mokly/viewer` 0.6.0 to read catalogues from this release.
* Rename `ManifestV9`, `ReviewResultV6` and `ScreenReviewV6` to `ManifestV10`, `ReviewResultV7` and `ScreenReviewV7`. `MoklyVersionError.boundary` can now be `"review"`.
* Use mokly-viewer/ and generations/, ownership v3 and upload v2. Older services reject publication with the documented version error until their receiver and viewer are updated.
* file-path identity and Markdown documents ([#131](https://github.com/mokly-ai/mokly-cloud/issues/131))
* Path identity removes id, navPath, entries and entriesDir. Use roots and file-derived paths. Rebuild manifest v8 and consume read model v4, review result v5, disclosure storage v4 and /view/<path>/ URLs. Earlier formats, URLs, ids, disclosure keys and configuration are not read or translated. The release note documents manual migration only.
* defineCollection, collection, and the collection types are removed; place entries with navPath or nested folder(). Generated manifests are schema v6 and the public catalogue read model is v2 (folder nodes, navPath, no collections or ancestors). Rebuild generated output after upgrading.

### Features

* add @mokly/viewer embeddable viewer package ([#76](https://github.com/mokly-ai/mokly-cloud/issues/76)) ([d7b0ac3](https://github.com/mokly-ai/mokly-cloud/commit/d7b0ac356b9397caf1db4e8c88add161da8c0f1b))
* add co-located entries and screen variants ([ce3da27](https://github.com/mokly-ai/mokly-cloud/commit/ce3da27f2c5d9d9c8e7fbb4faf1b9cac5b167a33))
* author screens and components as HTML with YAML front matter ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* **browse:** group screen variants ([c1af449](https://github.com/mokly-ai/mokly-cloud/commit/c1af44908aabce9b31072796c4f3e5c0f2f4a9cf))
* **browse:** mark changed views ([c956d87](https://github.com/mokly-ai/mokly-cloud/commit/c956d877c478d5c98fb2afb24eb3afae84ab4555))
* **browse:** show changed variants ([549ab00](https://github.com/mokly-ai/mokly-cloud/commit/549ab00a91b38bbd015715cd77f8951d3ae2d52a))
* classify each changed CSS rule by the elements that it matches ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* declare component CSS with the `stylesheets` field ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* **design:** add the disabled and validation roles ([d4228f9](https://github.com/mokly-ai/mokly-cloud/commit/d4228f90b97b2698a1b6bed53ddbdf446d4750c8))
* **desktop:** put the Mac window buttons in the app's top bar ([#397](https://github.com/mokly-ai/mokly-cloud/issues/397)) ([1a5d2b2](https://github.com/mokly-ai/mokly-cloud/commit/1a5d2b2418b82556afebdaaf35e8506e6c04c79f))
* **desktop:** release from a release pull request with safe Mac updates ([#423](https://github.com/mokly-ai/mokly-cloud/issues/423)) ([e75947e](https://github.com/mokly-ai/mokly-cloud/commit/e75947e27e580ac7b840f95a65f059d812b36810))
* file-path identity and Markdown documents ([#131](https://github.com/mokly-ai/mokly-cloud/issues/131)) ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))
* **frame:** extract @mokly/frame and @mokly/model from the viewer ([#286](https://github.com/mokly-ai/mokly-cloud/issues/286)) ([7058b0d](https://github.com/mokly-ai/mokly-cloud/commit/7058b0dde3252d0e982a47e030ebc0238c94f3d8))
* give entry details content ids and add a deployment file ([#224](https://github.com/mokly-ai/mokly-cloud/issues/224)) ([f93afce](https://github.com/mokly-ai/mokly-cloud/commit/f93afceaa1d94de3526c4825cc11708c951678ba))
* keep a component's usage lists in its parent detail ([#223](https://github.com/mokly-ai/mokly-cloud/issues/223)) ([0a1d351](https://github.com/mokly-ai/mokly-cloud/commit/0a1d351dfae463893117f8a6e433ef01e36fe41b))
* move generated output to manifest v10, catalogue read model v6 and review result v7 ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* read the configuration from mokly.config.json ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* rebuild the Mokly backend as a Rust core ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* **registry:** add screen variants ([1040175](https://github.com/mokly-ai/mokly-cloud/commit/1040175b4480bcec08d37c571102d8bb2c9e4495))
* remove review.json; compare from the index and entry details ([#217](https://github.com/mokly-ai/mokly-cloud/issues/217)) ([c65aaef](https://github.com/mokly-ai/mokly-cloud/commit/c65aaef6b533cb4a004401f9593169d60b6d92bf))
* remove source-path evidence inputs ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* rename the versioned manifest and review types ([#179](https://github.com/mokly-ai/mokly-cloud/issues/179)) ([34e4bb0](https://github.com/mokly-ai/mokly-cloud/commit/34e4bb0324c5e22e98f21120a800e2a165481d34))
* render comparisons from sources without generated output ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* render the Browse shell in the browser from catalogue index v7 ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* replace check, export, and review with serve, build, and publish ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* replace collections with navigation paths ([#123](https://github.com/mokly-ai/mokly-cloud/issues/123)) ([b4314fe](https://github.com/mokly-ai/mokly-cloud/commit/b4314fec74ea931862a8ab2afab69d560040396a))
* show previous versions of removed pages and screens ([#98](https://github.com/mokly-ai/mokly-cloud/issues/98)) ([a177abd](https://github.com/mokly-ai/mokly-cloud/commit/a177abd22da825576a11c7d102232c71b7d83f32))
* simplify generated output and delivery ([#156](https://github.com/mokly-ai/mokly-cloud/issues/156)) ([b39d89a](https://github.com/mokly-ai/mokly-cloud/commit/b39d89a48b4013c331ac0d20072b1ffb9136c1af))
* **ui:** add the @mokly/ui shared UI package ([#243](https://github.com/mokly-ai/mokly-cloud/issues/243)) ([e4c6d2c](https://github.com/mokly-ai/mokly-cloud/commit/e4c6d2c850fd26dd10392d061c6c9c2ae5d2af25))
* **ui:** move the controls to @mokly/ui, 2 of 5 ([#251](https://github.com/mokly-ai/mokly-cloud/issues/251)) ([7edabc3](https://github.com/mokly-ai/mokly-cloud/commit/7edabc306d6983c43824e1425782215e44e0d7f0))
* **ui:** move the inspector to @mokly/ui, 3 of 5 ([#253](https://github.com/mokly-ai/mokly-cloud/issues/253)) ([9f68de1](https://github.com/mokly-ai/mokly-cloud/commit/9f68de1695320adfec9ef5b112cd7865f313b283))
* **ui:** move the layout and theme to @mokly/ui, 5 of 5 ([#255](https://github.com/mokly-ai/mokly-cloud/issues/255)) ([8eb2b9a](https://github.com/mokly-ai/mokly-cloud/commit/8eb2b9a0ffc5fd49e15f996e7277fa4237ad46d5))
* **ui:** move the preview views to @mokly/ui, 4 of 5 ([#254](https://github.com/mokly-ai/mokly-cloud/issues/254)) ([8c2bbff](https://github.com/mokly-ai/mokly-cloud/commit/8c2bbff2c146a2f77f469668e342da127e3e0397))
* **ui:** move the shell chrome to @mokly/ui, 1 of 5 ([#249](https://github.com/mokly-ai/mokly-cloud/issues/249)) ([14c6f9e](https://github.com/mokly-ai/mokly-cloud/commit/14c6f9ec4c6a328bd90a5cc06481ebf45e409fd9))
* **ui:** use neutral Graphite greys for the dark theme ([#299](https://github.com/mokly-ai/mokly-cloud/issues/299)) ([d83859b](https://github.com/mokly-ai/mokly-cloud/commit/d83859b90e5c8eb72365d4cf45910152461a59bd))
* use one props and variants model for every entry kind ([#199](https://github.com/mokly-ai/mokly-cloud/issues/199)) ([d935e6a](https://github.com/mokly-ai/mokly-cloud/commit/d935e6a6613b057d343c56aea4aba52f47a71d00))
* **viewer:** add Auto/Light/Dark appearance ([#96](https://github.com/mokly-ai/mokly-cloud/issues/96)) ([d4228f9](https://github.com/mokly-ai/mokly-cloud/commit/d4228f90b97b2698a1b6bed53ddbdf446d4750c8))
* **viewer:** add comment anchoring primitives ([#84](https://github.com/mokly-ai/mokly-cloud/issues/84)) ([adac9e1](https://github.com/mokly-ai/mokly-cloud/commit/adac9e1d56549a5ba164bf90508a93fd59d34e44))
* **viewer:** add route-scoped shell bootstraps ([#120](https://github.com/mokly-ai/mokly-cloud/issues/120)) ([b2c82c1](https://github.com/mokly-ai/mokly-cloud/commit/b2c82c1591c91f2550a66c464833b1f864bdab07))
* **viewer:** adopt the mokly-cloud logo ([#119](https://github.com/mokly-ai/mokly-cloud/issues/119)) ([3699c56](https://github.com/mokly-ai/mokly-cloud/commit/3699c56619fd9450a001547ffc7e92b9f8536fba))
* **viewer:** align comparison pane scrolling ([#121](https://github.com/mokly-ai/mokly-cloud/issues/121)) ([d71b03b](https://github.com/mokly-ai/mokly-cloud/commit/d71b03b7dc40710ef8b187beb6a25ea7a07d6fda))
* **viewer:** check catalogue content at receiver boundaries ([#285](https://github.com/mokly-ai/mokly-cloud/issues/285)) ([b219642](https://github.com/mokly-ai/mokly-cloud/commit/b2196424d384ee9d0313fcafeda4608cca7900f7))
* **viewer:** hide removed entries from the All filter ([#417](https://github.com/mokly-ai/mokly-cloud/issues/417)) ([098d108](https://github.com/mokly-ai/mokly-cloud/commit/098d1080aa305eb92ab7fd891191c021de464f55))
* **viewer:** hydrate the shared Browse shell ([#95](https://github.com/mokly-ai/mokly-cloud/issues/95)) ([b5c9f07](https://github.com/mokly-ai/mokly-cloud/commit/b5c9f07dc70290c990f9608fc0d75e58188a50b5))
* **viewer:** present removed previews as viewer-owned documents ([#104](https://github.com/mokly-ai/mokly-cloud/issues/104)) ([f23c376](https://github.com/mokly-ai/mokly-cloud/commit/f23c376966343a226a8b7e76aee32a784cf08fa4))
* warn on stylesheet renderer seeds and align the docs ([#218](https://github.com/mokly-ai/mokly-cloud/issues/218)) ([89c12ef](https://github.com/mokly-ai/mokly-cloud/commit/89c12ef1726bd29cd5e8c029e83bbe58dba7e3de))


### Bug Fixes

* align screen variants and history ([#115](https://github.com/mokly-ai/mokly-cloud/issues/115)) ([2ec4d83](https://github.com/mokly-ai/mokly-cloud/commit/2ec4d837df2c2fdbd74453b5844a36bd9b4272bf))
* **browse:** follow the shown view and share Changes activation ([207277d](https://github.com/mokly-ai/mokly-cloud/commit/207277d396782d9a3773802f07670bdae00931b2))
* **browse:** keep view evidence on screen ([8293010](https://github.com/mokly-ai/mokly-cloud/commit/82930108290ab886c644085baa0f2a85f53aea08))
* **catalogue:** keep authored variant order and per-view status ([25f734a](https://github.com/mokly-ai/mokly-cloud/commit/25f734af72525949a7444e45b76cbe37fface1b7))
* **export:** read only specifiers in scripts ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))
* **graph:** report closure warnings in Serve and previews (finding 1) ([89c12ef](https://github.com/mokly-ai/mokly-cloud/commit/89c12ef1726bd29cd5e8c029e83bbe58dba7e3de))
* prevent output write and frame usage races ([#129](https://github.com/mokly-ai/mokly-cloud/issues/129)) ([800fe9f](https://github.com/mokly-ai/mokly-cloud/commit/800fe9f88a0173429b25baa1bcf41ed9e59b2256))
* **release:** build model before the frame registration archive ([7058b0d](https://github.com/mokly-ai/mokly-cloud/commit/7058b0dde3252d0e982a47e030ebc0238c94f3d8))
* **release:** pin viewer initial version ([#78](https://github.com/mokly-ai/mokly-cloud/issues/78)) ([65feea8](https://github.com/mokly-ai/mokly-cloud/commit/65feea88c876ee79a5bd1feef16705caa66eebbc))
* **shell:** match inspector divider to nav divider ([#90](https://github.com/mokly-ai/mokly-cloud/issues/90)) ([9bd6f20](https://github.com/mokly-ai/mokly-cloud/commit/9bd6f20ab10cc8fb403de68359de59dd82d94141))
* **ui:** size the preview note by its own text, not the host root font ([#373](https://github.com/mokly-ai/mokly-cloud/issues/373)) ([6995b84](https://github.com/mokly-ai/mokly-cloud/commit/6995b84b75465f090ef41c6c0ddb768381b7fde8))
* **verification:** name the right command in two errors (finding 5) ([89c12ef](https://github.com/mokly-ai/mokly-cloud/commit/89c12ef1726bd29cd5e8c029e83bbe58dba7e3de))
* **viewer:** authenticate frame document handoffs ([#99](https://github.com/mokly-ai/mokly-cloud/issues/99)) ([b95ad47](https://github.com/mokly-ai/mokly-cloud/commit/b95ad472c04768e777bc8f2d3b0555380f0e8f61))
* **viewer:** keep a working preview ready after an inspection error ([#331](https://github.com/mokly-ai/mokly-cloud/issues/331)) ([88b0147](https://github.com/mokly-ai/mokly-cloud/commit/88b014719ab47ccf73d09e18f3cb1594f5ba25cc))
* **viewer:** keep stacked narrow frames reachable ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))
* **viewer:** keep the search when a listed row shows the destination ([#306](https://github.com/mokly-ai/mokly-cloud/issues/306)) ([760a2c2](https://github.com/mokly-ai/mokly-cloud/commit/760a2c2941a706a451e7d010eed8ed7aed5404a6))
* **viewer:** repair embedded stylesheet layout ([#103](https://github.com/mokly-ai/mokly-cloud/issues/103)) ([dde661c](https://github.com/mokly-ai/mokly-cloud/commit/dde661c7695773170e8c86ee1960bf9e4eab144c))
* **viewer:** resolve effective views ([#112](https://github.com/mokly-ai/mokly-cloud/issues/112)) ([d665d06](https://github.com/mokly-ai/mokly-cloud/commit/d665d066388a1e21efc0016f32536909e040acdd))
* **viewer:** route asynchronous document failures to the catalogue failure state ([#362](https://github.com/mokly-ai/mokly-cloud/issues/362)) ([c2fe4bf](https://github.com/mokly-ai/mokly-cloud/commit/c2fe4bf2a4043e315eb888b86542cb44ec93cce0))
* **viewer:** send same-origin cookies from the standalone shell ([#289](https://github.com/mokly-ai/mokly-cloud/issues/289)) ([b1c6d6b](https://github.com/mokly-ai/mokly-cloud/commit/b1c6d6be46ebe760a3533fec741015d511a284ff))
* **viewer:** wait for slow previews and recover focus after Try again ([#428](https://github.com/mokly-ai/mokly-cloud/issues/428)) ([3e09c61](https://github.com/mokly-ai/mokly-cloud/commit/3e09c6150e076abb0caead6fa2af8500087aece9))


### Documentation

* present moves in the guides and contracts ([c4138a0](https://github.com/mokly-ai/mokly-cloud/commit/c4138a0b9578448d81ce2a2868bd7ec47f5a88c6))


### Code Refactoring

* **viewer:** split the in-frame runtime into a core and a wrapper ([7058b0d](https://github.com/mokly-ai/mokly-cloud/commit/7058b0dde3252d0e982a47e030ebc0238c94f3d8))
