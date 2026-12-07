# Meeting notes: Class waitlist kick-off

*Made-up example for trying `/keep-the-why:distill`. The product, people and details are fictional.*

**Date:** 2026-12-03
**Attendees:** Dana (product owner), Marcus (studio operations), Leo (developer), Priya (developer), Sam (support lead)
**Recording length:** 52 minutes. Summary generated from the transcript.

## Summary

The team discussed adding a waitlist to full fitness classes in the booking app. Discussion covered how members get
offered a freed-up spot, payment timing, limits, notifications, naming, and the impact on the legacy booking API.
Overall the team is aligned on the direction and aims to have a first version in the next release.

## Discussion points

### 1. Offering a freed-up spot

- Dana opened by proposing that when a spot frees up, the first person on the waitlist gets a notification and has
  2 hours to confirm, otherwise it passes to the next person.
- Marcus said this is what the old desk process did and it "fails all the time": people don't see the message in time,
  so classes start with empty spots. Front-desk staff spend the first 10 minutes of every class phoning people.
- Leo pointed out that a 2-hour hold also makes the logic harder, with timers and expiries.
- After some back and forth, the group agreed to **automatically move the next person into the class** when a spot
  frees up, with no confirmation step. Members who don't want it can cancel as usual.
- Sam raised that auto-moving people might lead to more no-shows. Marcus said no-shows are already tracked and penalised,
  so it's fine.
- Dana: "OK, auto-promote it is. Let's not do the 2-hour thing."

### 2. Payment

- Priya asked when a promoted member is charged. Currently members are charged at booking.
- Sam said refunds are the biggest source of support tickets for classes, mostly late cancellations.
- Agreed: **members promoted from the waitlist are charged when the class starts, not when they are promoted**, so a
  late cancellation doesn't need a refund.
- Priya suggested this might as well apply to all bookings. Dana said maybe later but not in scope now; only waitlist
  promotions for this release.

### 3. Waitlist size

- Marcus: on popular classes they've seen 40+ people on the paper list, and nobody past the first 8 or so ever gets in.
- Agreed to **cap the waitlist at 10 people per class**, because beyond that nobody realistically gets a spot and it
  just sets false expectations.
- Leo estimated the cap as "basically free", maybe half a day.

### 4. Notifications

- Discussion about SMS. Sam said members ask for it. Leo said the current SMS provider contract ends in January and
  procurement is choosing a new one.
- Agreed: **push and email only for now; no SMS until the new SMS provider contract is signed.**
- Leo mentioned we could build an abstraction layer for notification channels so swapping providers is easy. Nobody
  objected but it wasn't discussed further.

### 5. Naming

- Sam said support gets confused tickets because the app says "standby" in one place, "queue" in another and
  "waiting list" on the website.
- Agreed: **call it "waitlist" everywhere members can see it**, never "standby" or "queue".

### 6. Legacy booking API

- Priya flagged that the old mobile app (2.x) still calls the legacy booking API directly.
- Agreed: **don't change the legacy booking API until version 3.0 of the mobile app ships**, because older app
  versions would break.

### 7. Other ideas

- Marcus floated rewarding members who give up spots early with points or badges. Dana liked it but said it's a separate
  conversation. Not agreed.
- Leo suggested a `waitlist_position` column on the bookings table and a cron job every 5 minutes to promote people.
  Priya thought an event when a booking is cancelled would be better. To be decided in the spike.

## Action items

- Leo: spike on the promotion mechanism (event vs scheduled job). Due Friday.
- Priya: check what payment provider calls are needed for charge-at-class-start. 3 points.
- Dana: write the user stories for waitlist v1 by Monday.
- Sam: draft the member-facing help text for the waitlist.
- Marcus: tell front-desk staff about the change once it's live.

## Open questions

- How do waitlist promotions work for members on class packs instead of pay-per-class?
- Should the cap be configurable per studio?
