#!/usr/bin/env python3
"""Writes the SideStore source (source.json) for one build of the app.

SideStore shows an update when the first entry in `versions` differs from the installed
version. It compares `version` as strict X.Y.Z, which is why builds are numbered 1.0.<run>.
The IPA's CFBundleShortVersionString / CFBundleVersion must equal `version` / `buildVersion`.

Usage: make-source.py --ipa PATH --version 1.0.7 --build 7 --download-url URL
       [--notes TEXT] --out source.json
Format: https://faq.altstore.io/developers/make-a-source
"""
import argparse
import hashlib
import json
import os
from datetime import datetime, timezone

REPO_RAW = "https://raw.githubusercontent.com/OndrejKutil/travel_tracker/main"
ICON_URL = f"{REPO_RAW}/ios/App/Assets.xcassets/AppIcon.appiconset/icon.png"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--ipa", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--build", required=True)
    parser.add_argument("--download-url", required=True)
    parser.add_argument("--notes", default="")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    with open(args.ipa, "rb") as handle:
        sha256 = hashlib.sha256(handle.read()).hexdigest()

    source = {
        "name": "Travel",
        "identifier": "com.ondrejkutil.travel.source",
        "subtitle": "The iPhone app of travel.ondrejkutil.com",
        "website": "https://travel.ondrejkutil.com",
        "iconURL": ICON_URL,
        "tintColor": "A9C7E0",
        "apps": [
            {
                "name": "Travel",
                "bundleIdentifier": "com.ondrejkutil.travel",
                "developerName": "Ondřej Kutil",
                "subtitle": "Your trips on one map",
                "localizedDescription": (
                    "Your trips, plans and lists, also without a connection, with widgets, reminders and a "
                    "Face ID lock. The app shows travel.ondrejkutil.com, so most changes come without an update."
                ),
                "iconURL": ICON_URL,
                "tintColor": "A9C7E0",
                "category": "lifestyle",
                "versions": [
                    {
                        "version": args.version,
                        "buildVersion": args.build,
                        "date": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                        "localizedDescription": args.notes or f"Build {args.build}",
                        "downloadURL": args.download_url,
                        "size": os.path.getsize(args.ipa),
                        "sha256": sha256,
                        "minOSVersion": "17.0",
                    }
                ],
                "appPermissions": {
                    "entitlements": ["com.apple.security.application-groups"],
                    "privacy": {
                        "NSFaceIDUsageDescription": "Travel uses Face ID to keep your trips private, if you turn the lock on."
                    },
                },
            }
        ],
        "news": [],
    }

    with open(args.out, "w", encoding="utf-8") as handle:
        json.dump(source, handle, ensure_ascii=False, indent=2)
        handle.write("\n")


if __name__ == "__main__":
    main()
