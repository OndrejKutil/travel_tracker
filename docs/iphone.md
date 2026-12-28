# Travel on an iPhone

The app is installed by [SideStore](https://sidestore.io), signed with your own free Apple account. That allows three such apps on a phone, SideStore among them, and each has to be renewed within seven days, which SideStore can do every night.

## Install

1. Connect LocalDevVPN, as for every install in SideStore.
2. SideStore › **Sources** › **+**, paste this and add it:
   `https://github.com/OndrejKutil/travel_tracker/releases/download/ios-source/source.json`
3. Open **Travel** there and press **Free**. When it asks about app extensions, **keep** them: that is the widgets.
4. Open Travel once with a connection and sign in. After that it opens without one too.

A nightly "Refresh All Apps" automation renews this app as well.

## Widgets

Hold an empty place on the home screen › **Edit** › **Add Widget** › **Travel**. For the lock screen: hold it › **Customize**.

- The next trip comes in three looks: a number, a map and the first ticket. During the trip each shows the whole day, and the ticket when a ride is next.
- What you tick in "Before you go" is shown at once and reaches the website when the app is opened next.
- Widgets get new data when the app is opened. They count down and follow the plan by themselves.

## Updates

The app shows the website, so most changes are there without doing anything. When the app itself changes, SideStore offers the update.

## For whoever builds it

- Fork: change `PageController.site`, `WKAppBoundDomains` in `ios/App/Info.plist`, and the bundle names in `ios/project.yml`, the entitlements, `Link.scheme` and `lib/google.ts`.
- `com.ondrejkutil.travel://auth/callback` has to be among the redirect addresses in Supabase, or signing in with Google opens the website instead of returning to the app.
