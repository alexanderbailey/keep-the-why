# Example: DECISIONS.md after `/keep-the-why:distill` on meeting-notes-waitlist.md

*From a real run on a throwaway project that already held one older decision ("Members must confirm a waitlist spot within 2 hours…"), which was replaced and moved to DECISIONS-HISTORY.md. The project's CLAUDE.md said "standby list"; Claude changed that line to "waitlist" to match the naming decision.*

---

# Decisions

Kept by keep-the-why. One entry per decision, newest first. When a decision changes,
its entry is replaced and the old version moves to DECISIONS-HISTORY.md.
Edit by hand any time.

## Don't change the legacy booking API
- Why: The 2.x mobile app still calls it directly and would break
- Agreed by: Priya, the team, 2026-12-03
- Source: meeting notes 2026-12-03
- About: legacy booking API
- Ends when: release `3.0` ships

## Call it "waitlist" everywhere members can see it, never "standby" or "queue"
- Why: Mixed names in app and website cause confused support tickets
- Agreed by: Sam (support lead), the team, 2026-12-03
- Source: meeting notes 2026-12-03
- About: customer-facing wording

## Waitlist notifications go by push and email only; no SMS
- Why: SMS provider contract ends in January and a new provider is still being chosen
- Agreed by: the team, 2026-12-03
- Source: meeting notes 2026-12-03
- About: notifications
- Ends when: the new SMS provider contract is signed

## Cap the waitlist at 10 people per class
- Why: Beyond ~8-10 nobody realistically gets a spot; a longer list sets false expectations
- Agreed by: Dana (product owner), Marcus (studio operations), 2026-12-03
- Source: meeting notes 2026-12-03
- About: waitlist

## Charge waitlist-promoted members when the class starts, not when promoted
- Why: Refunds for late cancellations are the top class support ticket; charging later avoids them
- Agreed by: Dana (product owner), Priya, Sam, 2026-12-03
- Source: meeting notes 2026-12-03
- About: waitlist, payments

## Auto-move the next waitlisted member into a freed spot; no confirmation step
- Why: Confirm-in-time failed: messages missed, classes started with empty spots, staff phoning people
- Agreed by: Dana (product owner), Marcus (studio operations), Leo, 2026-12-03
- Source: meeting notes 2026-12-03
- About: waitlist
- Replaces: Members must confirm a waitlist spot within 2 hours or it passes on (2026-10-01)
