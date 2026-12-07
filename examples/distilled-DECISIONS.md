# Example: DECISIONS.md after `/keep-the-why:distill` on meeting-notes-waitlist.md

*From a real run on a throwaway project that already held one older decision ("Confirming a waitlist spot": members get 2 hours to confirm), which was replaced and moved to DECISIONS-HISTORY.md. The project's CLAUDE.md said "standby list"; Claude changed that line to "waitlist" to match the naming decision. Tasks, estimates, ideas nobody agreed to and implementation guesses were left out.*

---

# Decisions

Kept by keep-the-why. One entry per decision, newest first: a short title, then the decision in one sentence.
When a decision changes, its entry is replaced and the old version moves to DECISIONS-HISTORY.md.
Edit by hand any time.

## Legacy booking API
- Decision: Don't change the legacy booking API until version 3.0 of the mobile app ships.
- Why: The old 2.x mobile app still calls it directly and would break.
- Agreed by: Dana (product owner), Priya, 2026-12-03
- Source: meeting notes 2026-12-03
- About: legacy booking API, mobile app
- Ends when: release `3.0` ships

## Calling it the waitlist
- Decision: Everywhere members can see it, we call it the "waitlist", never "standby" or "queue".
- Why: Mixed names in the app and website were causing confused support tickets.
- Agreed by: Dana (product owner), Sam, 2026-12-03
- Source: meeting notes 2026-12-03
- About: customer-facing wording

## No SMS for now
- Decision: Waitlist notifications go by push and email only, with no SMS until the new SMS provider contract is signed.
- Why: The current SMS provider contract ends in January and procurement is choosing a new one.
- Agreed by: Dana (product owner), Leo, Sam, 2026-12-03
- Source: meeting notes 2026-12-03
- About: notifications
- Ends when: the new SMS provider contract is signed

## Waitlist size
- Decision: A class waitlist holds at most 10 people.
- Why: Beyond that nobody realistically gets a spot, and a longer list just sets false expectations.
- Agreed by: Dana (product owner), Marcus (studio operations), 2026-12-03
- Source: meeting notes 2026-12-03
- About: waitlist

## Charging promoted members
- Decision: Members promoted from the waitlist are charged when the class starts, not when they are promoted.
- Why: Late cancellations then don't need a refund, and refunds are the biggest source of class support tickets.
- Agreed by: Dana (product owner), Priya, Sam, 2026-12-03
- Source: meeting notes 2026-12-03
- About: waitlist, payments

## Filling a freed-up spot
- Decision: When a spot frees up, the next person on the waitlist is moved into the class automatically, with no confirmation step, and they can cancel as usual if they don't want it.
- Why: With a confirmation window people miss the message in time, so classes start with empty spots and front-desk staff spend the start of every class phoning people.
- Agreed by: Dana (product owner), Marcus (studio operations), Leo, Priya, Sam, 2026-12-03
- Source: meeting notes 2026-12-03
- About: waitlist
- Replaces: Confirming a waitlist spot (2026-10-01)
