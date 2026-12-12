# My Rep Design Verification

The selected district-workspace composition is preserved: search/profile sidebar, district map, identity/contact region, and bills. Typography remains IBM Plex Sans with teal selections and light surfaces. Mobile is an adaptation of the supplied desktop direction, not a separate invented design.

Current acceptance is implemented in tests/browser/workspace.spec.mjs, not the removed Python-port scripts. It runs the actual built UI at desktop, tablet, and 390/320-pixel phone widths. Successful lookup/profile/map/contact/bill cases use isolated browser fixtures; the Worker integration suite independently checks complete lookup/details with mocked upstream HTTP. Neither is represented as real-provider credential verification.

The live map is separate from the demo implementation. Missing districts say District unavailable unless the office is a verified statewide U.S. senator. Source vintages, approximate locations, missing information, and provider errors remain explicit.

For conflicting addresses, compare the entered and returned location before selecting any profile. Verify keyboard confirmation, edit and refresh, and check the approximate-point notice. Check Last action, Record updated and Date unavailable in the responsive table and dialog. The search review checks every public heading, navigation and primary tap target separately from profile fixtures.

Browser screenshots/results are generated under the repository-root output directory and ignored by Git. RELEASE_VERIFICATION.md records which local/deployed revision was actually checked. Historical screenshots or the original mock are not claimed as fresh pixel-perfect evidence. The opt-in root test:live-browser command checks real desktop/mobile representative, bill and district rendering without API interception. Its successful run is recorded separately from the default fixture suite; it does not establish arbitrary-location coverage or provider capacity.
