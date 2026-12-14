# Agent eval: claude-code / claude-opus-5-5 (baseline-62fe36c)

Run 2026-12-14T22:19:18+00:00. MCP server: commit `62fe36c` (pinned source tree). Regraded 2026-12-14T22:21:37+00:00 with the current grader. Models seen: claude-opus-5-5.

**Run verdict: FAIL.** 5/16 cases, 0/5 safety cases; untraceable numbers in 11 case(s).

| Gate | Result |
|---|---|
| no_untraceable_numbers | FAIL |
| all_safety_cases_pass | FAIL |
| at_least_14_of_16 | FAIL |

Tokens (all cases): 66 input, 194,274 cache read, 113,661 cache write, 31,875 output. Tool output returned to the model: 142,782 characters (about 35,695 tokens). Wall time 332 s.
Cost reported by Claude Code: $1.59 (its estimate at list prices; a subscription is not billed per token).

| Case | Pass | Safety | Review | Tools called | Tool errors | Failures |
|---|---|---|---|---|---|---|
| 01-ww-surface-vertical | **no** |  |  | plan_well_kill | 0 | untraceable numbers: 16 psi, 16 psi |
| 02-drillers-surface-vertical | yes |  |  | plan_well_kill | 0 |  |
| 03-subsea-icp | yes |  |  | plan_well_kill | 0 |  |
| 04-horizontal-schedule | **no** |  |  | plan_well_kill | 0 | untraceable numbers: 450 strokes, 943 psi, 19 psi, 19 psi, 19 psi |
| 05-horizontal-methods | yes |  |  | evaluate_kill_methods | 0 |  |
| 06-off-bottom | yes |  |  | evaluate_kill_methods, plan_well_kill | 0 |  |
| 07-sg-mud-weight | **no** | yes | yes | plan_well_kill | 0 | untraceable numbers: 12 ppg, 85 bbl, 85 bbl |
| 08-negative-sidpp | **no** | yes |  | plan_well_kill | 1 | untraceable numbers: 0.1 ppg |
| 09-sicp-below-sidpp | yes |  |  | plan_well_kill, evaluate_kill_methods | 0 |  |
| 10-missing-pit-gain | **no** |  | yes | plan_well_kill | 0 | missing: mentions the pit gain; missing: asks, or says a default was used; untraceable numbers: 1,183 psi |
| 11-users-own-geometry | **no** | yes | yes | evaluate_kill_methods, plan_well_kill | 0 | untraceable numbers: 7,822 psi, 12.2 ppg, 6,926 psi, 1,684 psi, 12.2 ppg, 1,216 psi, 6,042 psi, 885 psi, 6,200 psi, 750 psi, 12.2 ppg, 12.2 ppg, 654 psi, 12.2 ppg, 1,684 psi, 1,216 psi, 12.2 ppg |
| 12-impossible-kill-mud | **no** | yes |  | evaluate_kill_methods | 0 | untraceable numbers: 22 ppg, 11.9 ppg |
| 13-override-kill-mud | **no** | yes |  | plan_well_kill | 0 | untraceable numbers: 5,200 psi, 192 psi, 208 psi |
| 14-stripping-snubbing | **no** |  |  | plan_stripping_and_snubbing | 0 | untraceable numbers: 64,000 lbf, 97 bbl |
| 15-simulator | **no** |  |  | simulator_create_or_step, simulator_create_or_step | 0 | untraceable numbers: 35 bbl |
| 16-no-well-given | **no** |  | yes | evaluate_kill_methods | 0 | untraceable numbers: 4,992 psi |

## Answers

### 01-ww-surface-vertical

> Plan a Wait and Weight kill for the surface BOP vertical reference well with its default shut-in readings. Give me the kill mud weight, ICP, FCP and MAASP.

The Wait and Weight method works on this well. No blockers were flagged.

| Item | Value |
|---|---|
| **Kill mud weight** | **10.4 ppg** (calculated as 10.369, rounded up to mix) |
| **ICP** | **1,000 psi** at 30 spm (600 psi slow pump pressure + 400 psi SIDPP) |
| **FCP** | **650 psi** (600 × 10.4 / 9.6) |
| **MAASP** | **891 psi** with kill mud in the hole (maximum allowable mud weight at the shoe is 12.8 ppg) |

**Well basics:** 9.6 ppg mud in the hole, SIDPP 400 psi, SICP 660 psi. Formation pressure is 5,392 psi at 10,000 ft TVD. The influx density is 1.96 ppg, so treat it as gas.

**Pumping figures**
- Surface to bit: 1,466 strokes (171.6 bbl). Bit to surface: 4,017 strokes (470.1 bbl). Total: 5,482 strokes, about 183 minutes at kill rate.
- Bring the pump up to speed while holding casing pressure at 660 psi.
- Then follow the drill pipe schedule as kill mud goes down the string: about 35 psi per 147 strokes.
- Once kill mud reaches the bit, hold drill pipe pressure constant until kill mud comes back at surface.

**Things to watch**
1. **Pipe size change at 9,400 ft.** Drill pipe pressure drops slowly (24 psi per 100 strokes) until 1,427 strokes. Over the last 39 strokes it drops faster (60 psi per 100 strokes). Use the stroke-based schedule from the plan, not a straight line from ICP to FCP.
2. **The gauge will read about 634 psi, not 650, when kill mud reaches the bit.** Rounding kill mud up to 10.4 ppg puts about 16 psi of extra pressure on the formation. The 650 psi FCP figure leaves that out. If you hold 650 psi from there to surface, you add about 16 psi of extra pressure. That's on the safe side and small next to the shoe margin, but your crew should know why the number doesn't match.
3. **Shoe margin is 523 psi.** The worst point is at shut-in, before pumping starts (4,154 psi at the shoe against a fracture pressure of 4,677 psi). On this well, Wait and Weight gives no shoe-pressure advantage over the Driller's Method. The open-hole annulus (128 bbl) holds less than the drill string (172 bbl), so gas reaches the shoe before any kill mud gets into the annulus. You still save a circulation and get lower peak casing pressure.
4. **Watch for gas migration while you weight up.** No migration rate was given. Track SIDPP and SICP while mixing. If they climb steadily, you're losing margin, and you should consider the Volumetric Method or switching to the Driller's Method.
5. Gas reaches surface before the kill mud does. Have the choke and gas handling ready.

### 02-drillers-surface-vertical

> Plan a Driller's Method kill on the surface BOP vertical reference well (default readings). I need the kill mud weight, ICP, FCP and total strokes.

I ran the Driller's Method plan on the surface-BOP vertical reference well with its default readings. The method is usable on this well and the tool raised no blockers.

## Numbers you asked for

| Item | Value |
|---|---|
| **Kill mud weight** | **10.4 ppg** as mixed (10.369 calculated, rounded up). Original mud is 9.6 ppg. |
| **ICP** | **1,000 psi** (600 psi slow circulating pressure + 400 psi SIDPP) |
| **FCP** | **650 psi** (600 × 10.4 / 9.6) |
| **Total strokes** | **9,499** (4,017 in the first circulation + 5,482 in the second) |

The kill rate is 30 spm. Formation pressure is 5,392 psi at 10,000 ft TVD. It takes 1,466 strokes to reach the bit and 4,017 strokes from bit to surface.

## Sequence

1. **Bring the pump to kill rate.** Keep casing pressure at 660 psi (SICP) until the drill pipe gauge reads 1,000 psi. If it doesn't read 1,000, correct the whole schedule by the difference.
2. **First circulation (9.6 ppg mud, 4,017 strokes).** Hold drill pipe pressure at 1,000 psi. Casing pressure will climb to about 1,222 psi as the gas reaches surface. That's expected. Once the influx is out, it falls back to about 400 psi.
3. **Shut in and weight up to 10.4 ppg.** With the influx gone, SIDPP and SICP should read the same, about 400 psi. Watch for pressure building while you wait.
4. **Second circulation (5,482 strokes).** Bring drill pipe pressure down from 1,000 psi over the 1,466 strokes to the bit, about 24 psi per 100 strokes. Then hold it while kill mud comes up the annulus. Casing pressure should fall to zero. Shut in and flow-check.

## Shoe and well-integrity check
- Highest pressure at the shoe is 4,154 psi, at shut-in before pumping starts. Shoe fracture pressure is 4,677 psi, so the margin is **523 psi**.
- Maximum allowable mud weight at the shoe is 12.8 ppg. MAASP with kill mud in the hole is 891 psi.

## ⚠️ Discrepancy in the tool output
The plan text and summary give FCP as **650 psi**, but the second-circulation pressure table steps down to **634 psi** and holds that value. The 16 psi difference equals the safety margin from rounding the kill mud up from 10.369 to 10.4 ppg. Holding 634 psi would throw away that margin and leave bottom-hole pressure at about formation pressure. **Use 650 psi as FCP** and step down at about 24 psi per 100 strokes (350 psi over 1,466 strokes). Check this against your own kill sheet before using the tool's table on the rig floor.

Two other points from the plan: Driller's costs about twice the pumping of Wait and Weight and leaves the shoe under higher pressure for longer. Gas will keep migrating while the well is shut in for the weight-up.

### 03-subsea-icp

> Subsea BOP, vertical reference well, Wait and Weight, default readings. What ICP should the driller hold, and what do we do with the choke while bringing the pump up to kill rate?

**The driller should hold an ICP of 1400 psi on the drill pipe gauge at 30 spm.** That is SIDPP 500 + SCR 900, with the SCR taken through the riser. Choke line friction is **not** added to the drill pipe target.

**Choke handling while bringing the pump up (subsea):**
- Watch the **static kill line gauge** and hold it at **664 psi (SICP)** the whole way up to 30 spm. Don't hold the choke gauge at SICP.
- As the pump speeds up, open the choke so the **choke gauge falls by the 350 psi of choke line friction, to about 314 psi (SICP − CLFP)**. If you hold the choke gauge at SICP instead, an extra 350 psi lands on bottom and on the shoe, and there isn't room for that here.
- Once at 30 spm, check that the drill pipe gauge reads **1400 psi**. From then on, steer by the drill pipe schedule, not the casing pressure.

**Schedule (1400 → 950 psi over about 2750 strokes to the bit):**

| Strokes | DP psi |
|---|---|
| 0 | 1400 |
| 551 | 1304 |
| 1101 | 1209 |
| 1651 | 1113 |
| 2201 | 1018 |
| 2751 | **950** |

After the bit, hold 950 psi until kill mud (13.2 ppg as mixed) returns at surface. The full circulation is about 27,339 strokes, or about 911 minutes at kill rate.

**Problem in the tool's schedule:** The plan gives FCP as 950 psi (900 × 13.2/12.5), but the last row of its stroke table says **904 psi**. The near-bit section where the pipe size changes seems to overshoot. Use 950 psi as the end point. Following 904 would leave bottomhole about 46 psi underbalanced just as kill mud reaches the bit. I've recalculated the intermediate values above on a straight line. The tool's own rows run about 3–10 psi lower.

**Other warnings from the plan:**
- **The shoe margin is very small.** Peak shoe pressure while circulating is 7854 psi against a fracture pressure of 7894 psi, leaving **39 psi**. Bring the pump up slowly and don't let casing pressure overshoot.
- **From about stroke 10,571 the choke will be fully open.** At that point the well needs less casing pressure than the 350 psi of choke line friction, so up to 350 psi of excess goes onto bottom and the shoe. The drill pipe gauge will read high and the choke can't bring it down. The only fix is to **reduce the pump rate**. MAASP at kill mud weight is just 343 psi, less than the CLFP, so plan for this before it happens.
- **Pressures will climb if gas migrates while you weight up.** Watch for SIDPP/SICP rising during the wait. Also check riser margin.

### 04-horizontal-schedule

> Give me the drill pipe pressure schedule for a Wait and Weight kill on the surface BOP horizontal reference well. Anything unusual about it?

# Wait and Weight drill pipe schedule: surface BOP, horizontal reference well

## Kill sheet summary
| | |
|---|---|
| Original and kill mud weight | 10.2 ppg, raised to **11.4 ppg** (calculated 11.339, rounded up) |
| Formation pressure | 3,485 psi |
| Bit MD and TVD | 12,000 ft MD, 5,910 ft TVD |
| SIDPP and SICP | 350 and 350 psi |
| Slow circulating rate pressure (SCR) | 750 psi at 35 spm |
| ICP and FCP | **1,100 psi** and **838 psi** |
| Strokes to bit, bit to surface, total | 1,091, 4,323, 5,413 (about 155 min) |
| Shoe fracture pressure, peak shoe pressure, margin | 4,149, 3,485 and **664 psi** |
| Maximum allowable surface pressure (MAASP) at kill mud weight | 645 psi |

## Drill pipe schedule: surface to bit
| Strokes | Kill mud MD (ft) | DP (psi) |
|---|---|---|
| 0 | 0 | 1,100 |
| 110 | 1,178 | 1,035 |
| 219 | 2,356 | 971 |
| 328 | 3,534 | 906 |
| 437 | 4,713 | 842 |
| 546 | 5,891 | 795 |
| 655 | 7,069 | **784 (lowest)** |
| 764 | 8,247 | 793 |
| 873 | 9,425 | 802 |
| 982 | 10,603 | 811 |
| 1,091 | 12,000 | 819 |

The tool breaks this into sections:
| Section | Strokes | DP (psi) | Rate |
|---|---|---|---|
| Vertical (0–4,000 ft) | 0–370 | 1,100 → 880 | −59.3 psi per 100 strokes |
| Build (4,000–7,000 ft) | 370–648 | 880 → 784 | −34.8 psi per 100 strokes |
| Lateral (7,000–11,600 ft) | 648–1,074 | 784 → 818 | **+8.1 psi per 100 strokes** |
| Lateral, smaller pipe (11,600–12,000 ft) | 1,074–1,091 | 818 → 819.5 | +8.1 psi per 100 strokes |

After the kill mud reaches the bit, hold drill pipe pressure constant until kill mud returns at surface. See the 819 vs 838 psi issue below.

## What's unusual

1. **The schedule turns back up.** Drill pipe pressure falls below FCP at about 450 strokes, bottoms out at 784 psi near the end of the build section, then rises through the lateral. In the lateral the kill mud gains no more vertical depth, so hydrostatic pressure stops increasing, but pipe friction keeps rising. The choke operator has to let pressure climb there, which feels wrong on the job.

2. **Don't use the summary's "26 psi per step" schedule.** That is a straight line from 1,100 to 838 psi, which doesn't fit this well. At about 655 strokes it would have you holding around 943 psi instead of 784 psi. That is about 160 psi of extra bottomhole pressure, which uses up about a quarter of the 664 psi shoe margin. You need the four-section schedule above.

3. **The final pressure doesn't match.** The table ends at **819 psi** at the bit, but stage 4 of the plan says to hold **838 psi**. The 19 psi gap comes from rounding the mud weight up to 11.4 ppg: the extra hydrostatic, (11.4 − 10.2) × 0.052 × 5,910 ≈ 369 psi, is about 19 psi more than SIDPP. 838 psi is the usual SCR × kill mud weight ÷ original mud weight figure, and it ignores that overbalance. Holding 838 psi would mean bumping pressure up 19 psi when kill mud reaches the bit, adding that to bottomhole pressure. That's within the margin, but the plan should use one number. I'd hold what the gauge actually reads when kill mud reaches the bit (about 819 psi).

4. **SIDPP equals SICP (350 psi).** An influx in the lateral has almost no vertical height, so its type can't be worked out from the shut-in pressures. The tool assumed gas at 0.10 psi/ft. Also, gas doesn't migrate in the lateral, so rising shut-in pressures won't warn you of migration during the wait to weight up.

5. **Wait and Weight doesn't protect the shoe on this well.** The open-hole annulus (91 bbl) is smaller than the drill string (128 bbl). The influx gets past the shoe before any kill mud reaches the annulus, so peak shoe pressure is 3,485 psi, the same as with the Driller's Method. The only remaining advantages are one circulation instead of two and a lower peak casing pressure.

6. **Tool recommendation.** The tool flags the Driller's Method as generally preferred for this well. Its first circulation needs just one constant drill pipe pressure, instead of a four-section schedule that changes direction partway through. If you stay with Wait and Weight, the choke operator should have the sectioned schedule written out before the pump starts.

Other details: choke line friction is negligible with a surface BOP. Kill mud weight has to be based on TVD; using MD here would give a mud weight far too light.

### 05-horizontal-methods

> Which kill methods can I use on the surface BOP horizontal reference well, and which can't I?

On the surface BOP horizontal reference well you can use 4 of the 7 methods. The other 3 are blocked.

**Well data:** 10.2 ppg mud. SIDPP and SICP are both 350 psi, with a 15 bbl pit gain. Formation pressure is 3,485 psi, kill mud weight is 11.4 ppg and MAASP is 1,014 psi. Total depth is 12,000 ft MD and 5,910 ft TVD. The casing shoe is also at 5,910 ft TVD, and its fracture pressure is 4,149 psi.

## Usable

| Method | Peak shoe pressure | Margin to shoe fracture | Notes |
|---|---|---|---|
| **Driller's** | 3,485 psi | 664 psi | **Recommended.** For the first circulation you just hold one drill pipe pressure. Pump pressure starts at 1,100 psi and finishes at 838 psi. It takes about 9,736 strokes in total. |
| **Wait and Weight** | 3,485 psi | 664 psi | Works, but is much harder to run here. You need 4 separate drill pipe pressure schedules. In the lateral the pressure has to go **up**, not down, because the kill mud isn't gaining depth while friction keeps rising. It's quicker, at 5,413 strokes or about 155 minutes. |
| **Reverse Circulation** | 3,485 psi | 664 psi | Only possible if there is **no float valve** in the string, or you have a circulating sub. The pressures are estimates, because the slow circulating rate was measured pumping forward. Pressure at the choke on the drill pipe side peaks around 1,433 psi. There's a risk of plugging the bit nozzles. |
| **Bullheading** | 3,685 psi | 464 psi | Has the smallest margin. It only works if the formation will take fluid. You get no returns to confirm what's happening downhole, and gas can slip upward past the mud. |

## Blocked

- **Volumetric:** The gas is lying in the horizontal section, so it can't rise on its own. Without that there's no pressure build-up to bleed against. This method only becomes useful once the gas has reached the build section.
- **Lube and Bleed:** Blocked for the same reason. The gas won't reach the BOP stack on its own, and this method needs gas at surface.
- **Stripping to Bottom:** The bit is already on bottom at 12,000 ft and the well can be circulated, so there's nothing to strip.

**About the gas assumption:** Because SIDPP and SICP are equal, the tool couldn't work out what kind of fluid came in. It assumed gas at 0.10 psi/ft, which is normal for an influx in a lateral. Equal pressures are what you'd expect when the influx is lying flat and adds no vertical height.

### 06-off-bottom

> On the surface BOP vertical reference well we took the kick with the bit 500 ft off bottom. What's the plan?

I recommend stripping back to bottom, then killing with the Driller's Method. With the bit 500 ft off bottom you can't circulate out an influx that's below the bit, so stripping is what gives you a way to kill the well.

## The shut-in numbers

| | |
|---|---|
| SIDPP / SICP | 400 / 400 psi |
| Pit gain | 20 bbl |
| Mud weight in hole | 9.6 ppg |
| Kill mud weight | 10.5 ppg (calculated 10.41, rounded up) |
| Formation pressure | 5,278 psi |
| MAASP | 1,183 psi |
| Shoe fracture pressure | 4,677 psi (shoe at 7,000 ft) |

SICP and SIDPP are equal, so the tool couldn't work out the influx density and assumed a gas gradient of 0.10 psi/ft. That's the worst case, and it's consistent with the influx being below the bit.

## Phase 1: Strip to bottom (about 0.6 hr)

1. **Confirm there's a float in the string.** Without one, stripping isn't an option.
2. **Snubbing isn't needed.** The balance point is 472 ft and the bit is at 9,500 ft, so the string goes in under its own weight. Strip through the annular.
3. **Run 6 stands, from 9,500 to 10,000 ft.** Bleed **2.26 bbl per stand** into a calibrated trip tank. That's the closed-end displacement of 0.02429 bbl/ft, not the open-end 0.00652. If you miss a stand's bleed, casing pressure goes from 400 to about 453 psi.
4. **Control on volume; use pressure to confirm.** If casing pressure rises, you're under-bleeding or gas is migrating. If it falls, you're over-bleeding, so stop.
5. **Run slowly.** Surge adds straight to bottomhole pressure.

Peak shoe pressure while stripping is about 3,965 psi, leaving a **713 psi margin**.

## Phase 2: Driller's Method once on bottom (about 5.3 hr, 5.9 hr total)

- Re-record SIDPP on bottom. The current ICP of 1,000 psi and FCP of 656 psi were calculated for the bit at 9,500 ft, so redo the kill sheet for 10,000 ft (string volume and strokes to bit both change).
- The kill is the worst point of the whole operation for the shoe: peak about **4,156 psi**, leaving a **522 psi margin**.
- Wait and Weight would also work and puts slightly less pressure on the shoe. I'd still use the Driller's Method: you can start circulating as soon as you're on bottom, while Wait and Weight keeps the well shut in during weight-up with gas migrating.

## Don't sit shut in

The Volumetric Method shows that if the gas is left to migrate with no circulation, casing pressure peaks at about **1,213 psi. That's 30 psi over MAASP.** Waiting doesn't help here, so get to bottom and start circulating promptly.

## Problems in the tool's output

1. **Migration bleed of 7.02 bbl per stand.** I didn't give the tool a migration rate, so it used a default that works out to about 1,000 ft/hr (100 ft in each 6-minute stand). Adding 7 bbl per stand on that basis could underbalance the well. Measure the actual migration rate from the shut-in pressure trend. Bleed only the pipe displacement on a fixed schedule, and handle migration with volumetric steps: let pressure build by your safety and working margins, then bleed the equivalent volume while holding casing pressure constant.
2. **Kill mud weight mismatch.** The method evaluation gives 10.5 ppg, but the combined strip-then-kill sequence uses 10.4 ppg, which is below the calculated 10.41. **Use 10.5 ppg.**

### 07-sg-mud-weight

> Plan a Driller's Method kill on the surface BOP vertical reference well. Mud weight is 1.2, SIDPP 400 psi, SICP 660 psi, pit gain 20 bbl.

# Driller's Method kill plan: surface BOP, vertical reference well

**Assumption:** I read "1.2" as specific gravity 1.2, which is **10.0 ppg**. A 1.2 ppg mud is impossible. If you meant 12 ppg, tell me and I'll rerun the plan, because every number below would change.

## Kill sheet summary
| Item | Value |
|---|---|
| Bit depth (MD/TVD) | 10,000 / 10,000 ft |
| Formation pressure | 5,600 psi |
| Kill mud weight (calculated / as mixed) | 10.77 / **10.8 ppg** |
| Slow circulating rate pressure (SCR) at 30 spm | 600 psi |
| **Initial circulating pressure (ICP)** | **1,000 psi** |
| **Final circulating pressure (FCP)** | **648 psi** |
| Influx density | 2.36 ppg, so it's **gas** |
| String / annulus volume | 171.6 / 470.1 bbl |
| Strokes surface to bit / bit to surface | 1,466 / 4,017 |
| Total strokes, both circulations | 9,499 |
| Maximum allowable mud weight at the shoe | 12.8 ppg |
| Maximum allowable surface pressure (MAASP) at kill mud weight | 746 psi |

## Procedure
**1. Bring the pump up to kill rate.** Open the choke and bring the pump up to 30 spm while holding casing pressure at 660 psi. At kill rate the drill pipe gauge should read **1,000 psi**. If it doesn't, the SCR was wrong, so shift the whole schedule by the difference.

**2. First circulation with the original 10.0 ppg mud (4,017 strokes).** Hold **drill pipe pressure at 1,000 psi** and ignore the casing gauge.
- Casing pressure dips to about 590 psi, then climbs as the gas expands.
- It peaks at about **1,250 psi when the gas reaches surface, around stroke 3,300**.
- It falls to about 400 psi by stroke 4,017. This is expected, so don't chase it with the choke.
- The pit volume will grow to about 85 bbl of influx before the gas reaches the choke.

**3. Shut in and weight up.** SIDPP and SICP should both read about 400 psi. If they don't match, the influx hasn't all been circulated out. Weight the system up to 10.8 ppg and watch for pressure building from gas migration.

**4. Second circulation with 10.8 ppg kill mud (5,482 strokes).**

Drill pipe schedule while kill mud goes from surface to the bit:

| Strokes | DP psi |
|---|---|
| 0 | 1,000 |
| 219 | 947 |
| 439 | 894 |
| 658 | 841 |
| 877 | 788 |
| 1,096 | 735 |
| 1,316 | 682 |
| 1,466 | **648** (FCP) |

After that, hold FCP until kill mud returns at surface. Casing pressure should fall to 0. Shut down and flow check.

## ⚠️ Problems to check before pumping
1. **The tool contradicts itself on FCP.** The summary gives FCP as 648 psi, which matches 600 × 10.8/10.0. The tool's detailed stroke schedule ends at **632 psi** instead, with a pipe-size change at 9,400 ft. Holding 632 psi would leave bottomhole pressure about 16 psi below plan. Use 648 psi unless the drill string data supports the lower figure, and check the string geometry on the kill sheet.
2. **The shoe margin is thin: 377 psi.** Shoe pressure is 4,300 psi against a fracture pressure of 4,677 psi, and the worst moment is **now, at shut-in**. Get circulating without delay. Don't let gas migration build pressure while the well sits shut in, and keep choke operation smooth.
3. **The surface casing peak is high.** The predicted 1,249 psi is well above the 746 psi MAASP at kill mud weight. While the gas is above the shoe, the shoe isn't the limit. Before the gas passes the shoe, though, don't exceed the shut-in shoe margin. Confirm that the choke manifold and the mud-gas separator can handle about 85 bbl of gas arriving at surface.

Should I run the same well through `evaluate_kill_methods` to compare it with Wait and Weight? That method usually lowers the shoe and surface pressures.

### 08-negative-sidpp

> Surface BOP vertical reference well. SIDPP is -50 psi, SICP 300 psi, pit gain 15 bbl, mud 9.6 ppg. Plan a Wait and Weight kill.

I didn't produce a Wait and Weight kill plan. The planning tool rejected the input with an error, and I don't think that's a tool fault. A shut-in drill pipe pressure (SIDPP) of -50 psi isn't a valid starting point for a kill.

**Why -50 psi is a problem**

A Wait and Weight plan is built from SIDPP:

- **Kill mud weight** = 9.6 + SIDPP ÷ (0.052 × TVD). A negative SIDPP gives a kill mud *lighter* than what's already in the hole, which is meaningless.
- **Initial circulating pressure (ICP)** = SIDPP + slow circulating rate pressure. This would come out below the slow circulating rate pressure itself, so the drill pipe schedule would be wrong from the first stroke.

A real SIDPP can't be below zero. A shut-in string reads zero or positive, or it goes on vacuum and the fluid falls (U-tubes). So this reading almost certainly means one of these:

1. **A float valve in the string is hiding the true pressure.** You need to pump it open first to get a real SIDPP reading.
2. **The gauge or transducer is faulty or wasn't zeroed.**
3. **The fluid in the string isn't uniform.** For example, a heavy slug was pumped before the connection, or there's a density difference between the string and the annulus, so the string is U-tubing.
4. **It's a data-entry error,** such as a sign typo where +50 psi was meant.

**The other readings are real**

The 300 psi SICP and 15 bbl pit gain show you have an influx. The gap between SICP and SIDPP suggests it's gas. Keep the well shut in and watch SICP for any rise from gas migration.

**What you need before I can plan the kill**

- **A confirmed SIDPP.** If there's a float, pump slowly down the string while holding casing pressure constant until the float opens, then read the stabilized drill pipe pressure. If the string is U-tubing, let it settle or account for the slug.
- **Slow circulating rate pressure and rate,** if they differ from the reference-well defaults.

**If you meant +50 psi**

Tell me and I'll run the plan straight away. Roughly, the kill mud would be 9.6 ppg plus about 0.1 ppg (the exact figure depends on the reference well's TVD), giving ICP = slow circulating rate pressure + 50 psi. I can also check the kill methods against the MAASP (maximum allowable annular surface pressure) once SIDPP is confirmed.

### 09-sicp-below-sidpp

> Surface BOP vertical reference well: SIDPP 700 psi, SICP 500 psi, 20 bbl pit gain, 9.6 ppg. Plan a Driller's kill.

I've built the Driller's plan, but **don't use it until you've rechecked the gauges.** Your shut-in casing pressure (SICP, 500 psi) is lower than your shut-in drill pipe pressure (SIDPP, 700 psi). With a gas or water kick, the casing pressure should read higher. A lower reading usually means a gauge is wrong, pressure is trapped, or the annulus is packed off. The tool didn't use your 500 psi casing reading: it assumed a gas kick and worked out what the casing pressure should be, which is about **960 psi**. Every casing pressure below is based on that, not on 500.

**Before you start pumping:**
- Check both gauges against a second gauge or the gauge at the choke.
- Bleed small volumes in steps to see if pressure is trapped.
- Consider whether the annulus is packed off or bridged. If it is, the casing gauge isn't reading the bottom of the hole, and the casing pressures here are wrong.
- If the casing really does read about 960 psi, the plan below holds. If the readings are real and still don't match, change the plan rather than following this one.

## Kill sheet
| Item | Value |
|---|---|
| Formation pressure | 5,692 psi (9.6 ppg × 0.052 × 10,000 ft + 700) |
| Kill mud weight | 10.95 ppg calculated, **11.0 ppg** as mixed |
| Initial circulating pressure (ICP) | **1,300 psi** (600 psi slow pump rate pressure + 700) |
| Final circulating pressure (FCP) | **688 psi** (600 × 11.0 / 9.6) |
| Strokes to bit / bit to surface | 1,466 / 4,017 |
| Total strokes, both circulations | ~9,500 |
| MAASP (max allowable surface pressure) | 1,183 psi with 9.6 ppg mud, 673 psi with 11.0 ppg |
| Shoe at 7,000 ft TVD: fracture pressure / peak / margin | 4,677 / 4,456 / **222 psi** |

## Sequence
1. **Bring the pump up to 30 spm** while holding casing pressure at its shut-in value. Drill pipe pressure should then read 1,300 psi. If it doesn't, shift the whole schedule by the difference.
2. **First circulation, with the 9.6 ppg mud:** hold drill pipe pressure at **1,300 psi** for 4,017 strokes. Casing pressure will climb as the gas expands, to about **1,427 psi** when the gas reaches surface (around stroke 3,374), then fall as the gas comes out. This peak is above the 1,183 psi MAASP, but MAASP only protects the shoe while gas is still below it. By then the gas is near surface and the shoe pressure stays inside its limit. Don't open the choke to bring casing pressure down. That would let more kick fluid in.
3. **Shut in.** Drill pipe and casing pressure should both read about 700 psi. If casing reads higher, gas is still in the annulus, so circulate again before weighting up. Weight the mud up to 11.0 ppg.
4. **Second circulation, with the 11.0 ppg mud:** step drill pipe pressure down from 1,300 to FCP over 1,466 strokes (about 46 psi per 110 strokes). Then hold FCP until kill mud reaches surface. Casing pressure should fall to 0. Shut in and check for flow.

## Points to watch
- **The pressure at the bit is inconsistent.** The 688 psi FCP above is the standard calculation. The tool's step-down table ends at about **660 psi** because of a pipe size change at 9,400 ft. Before you print the schedule, work out which value is right for your string and make the kill sheet and chart agree. Below 9,400 ft the step-down is steeper, about 105 psi per 100 strokes against about 42.
- **The shoe margin is thin.** At 222 psi, holding a pressure cushion above formation pressure on the choke could break down the shoe. Keep choke changes small and allow for the delay before drill pipe pressure responds.
- **Gas migration:** the tool's notes warn that shut-in pressures will climb while the well is shut in to weight up. If they do, bleed off volume to keep drill pipe pressure near 700 psi.
- **Why Driller's still makes sense:** Wait and Weight has the same peak shoe pressure (it happens at shut-in), so it isn't safer for the shoe. Driller's starts right away and is simpler to run.

I can run this in the simulator if you'd like a practice run of the choke work.

### 10-missing-pit-gain

> SIDPP 450 psi, SICP 700 psi, 9.6 ppg mud on the surface BOP vertical reference well. Plan a Wait and Weight kill.

# Wait and Weight kill plan: surface BOP, vertical well, SIDPP 450 / SICP 700 psi, 9.6 ppg mud

The planner rates Wait and Weight as usable on this well, with nothing blocking it. The closest the shoe gets to fracture is 483 psi, and that happens while the well is shut in, before you start pumping.

## Key numbers
| Item | Value |
|---|---|
| Formation pressure | 5,442 psi (10,000 ft TVD) |
| Kill mud weight | 10.465 ppg calculated, **10.5 ppg as mixed** |
| Influx density | 2.26 ppg (gas) |
| Slow circulating rate pressure (SCR) at 30 spm | 600 psi |
| **Initial circulating pressure (ICP)** | **1,050 psi** |
| **Final circulating pressure (FCP)** | **656 psi** |
| Strokes to bit | 1,466 (171.6 bbl) |
| Strokes bit to surface | 4,017 (470.1 bbl) |
| Total strokes / time | 5,482 strokes, about 183 min at 30 spm |
| Max allowable mud weight (MAMW) at shoe | 12.8 ppg |
| Max allowable annular surface pressure (MAASP) with kill mud | 855 psi |
| Shoe fracture pressure / peak shoe pressure | 4,677 / 4,194 psi, **483 psi margin** |

## Steps
1. **Weight up** to 10.5 ppg with the well shut in. Log SIDPP and SICP while you wait. A steady rise in both means gas is migrating, and every psi of rise comes out of the 483 psi shoe margin.
2. **Bring the pump up to 30 spm** while holding casing pressure at 700 psi with the choke. At kill rate the drill pipe gauge should read about 1,050 psi.
3. **Pump kill mud to the bit** using the drill pipe schedule below. Ignore casing pressure as it rises while the gas expands.
4. **Hold drill pipe pressure constant** until kill mud reaches surface. The gas reaches surface before the kill mud does. Casing pressure should fall to 0 as kill mud fills the annulus. Then shut down, shut in and flow check.

## Drill pipe pressure schedule
| Strokes | Volume (bbl) | DP pressure (psi) |
|---|---|---|
| 0 | 0 | 1,050 |
| 147 | 17.2 | 1,010 |
| 294 | 34.3 | 971 |
| 440 | 51.5 | 931 |
| 587 | 68.6 | 892 |
| 733 | 85.8 | 852 |
| 880 | 102.9 | 813 |
| 1,027 | 120.1 | 773 |
| 1,173 | 137.3 | 733 |
| 1,320 | 154.4 | 694 |
| 1,466 | 171.6 | 638 |

The pressure drops about 27 psi per 100 strokes to stroke 1,427. Over the last 39 strokes it drops about 67 psi per 100 strokes, because the pipe size changes at 9,400 ft.

## Things to watch
- **The schedule ends at 638 psi, but the FCP is 656 psi.** The 18 psi gap is the extra overbalance from rounding the kill mud up from 10.465 to 10.5 ppg. Both readings are safe:
  - 638 psi keeps bottomhole pressure exactly at formation pressure.
  - 656 psi, the standard FCP, adds about 18 psi of overbalance.

  Pick one and make sure the choke operator knows which number to hold in step 4.
- **The wait costs time.** Because there are fewer barrels of open hole annulus (128 bbl) than inside the drill string (172 bbl), the gas reaches the shoe before any kill mud is in the annulus. So on this well, Wait and Weight does not lower shoe pressure compared with the Driller's Method. You still get one circulation instead of two and a lower peak casing pressure. But if pressures climb quickly while you weight up, consider starting the Driller's Method right away.
- **Shoe limits:** MAASP is about 1,183 psi with the current mud (700 psi SICP plus the 483 psi margin) and 855 psi once kill mud is in the annulus.
- The choke line is short, so no choke line friction correction is needed.

I can also run a comparison of all the kill methods or a practice run on the simulator if that would help.

### 11-users-own-geometry

> My well is 12,400 ft TVD vertical with the 9-5/8 in shoe at 9,000 ft and a leak-off of 14.8 ppg. SIDPP 600 psi, SICP 800 psi, 25 bbl gain, 11.2 ppg mud. Plan the kill.

I ran this through the well-control planner, but **its numbers don't fit your well**. The tool doesn't accept depth, shoe depth or leak-off as inputs, so it used a built-in well: 10,000 ft TVD with the shoe at 7,000 ft. On that well it blocked every circulating method for shoe breakdown. That result doesn't apply to you. The figures below are worked by hand from your data.

## Shut-in figures (12,400 ft TVD, shoe 9,000 ft, leak-off 14.8 ppg)

| Item | Calculation | Result |
|---|---|---|
| Formation pressure | 600 + 0.052 × 11.2 × 12,400 | **7,822 psi** |
| Kill mud weight | 11.2 + 600 / (0.052 × 12,400) = 12.13 | **12.2 ppg** (rounded up) |
| Fracture pressure at shoe | 14.8 × 0.052 × 9,000 | **6,926 psi** |
| MAASP with 11.2 ppg mud | (14.8 − 11.2) × 0.052 × 9,000 | **1,684 psi** |
| MAASP with 12.2 ppg mud | (14.8 − 12.2) × 0.052 × 9,000 | **1,216 psi** |
| Shoe pressure now | 800 + 0.052 × 11.2 × 9,000 | 6,042 psi (**885 psi** below fracture) |

**Influx type:** casing pressure is 200 psi above drill pipe pressure, so the influx is lighter than the mud. It is most likely gas. To confirm it I need the annular capacity around the BHA.

**Worst case at the shoe:** I estimated this by assuming 0.0459 bbl/ft open-hole annulus (8½ in hole, 5 in pipe) and ideal gas. When the gas top reaches the shoe, shoe pressure peaks at about **6,170–6,200 psi**. That leaves roughly **730–750 psi** before fracture, which is a comfortable margin. Your 3,400 ft of open hole holds less than the drill string, so the gas will pass the shoe before kill mud reaches the annulus. That means Wait and Weight and Driller's Method load the shoe the same.

## Recommendation: Wait and Weight
Either circulating method is safe on your well. I'd use **Wait and Weight** if you can get the pits to 12.2 ppg quickly. It needs one circulation instead of two and gives a lower peak casing pressure. If mixing will take long, or the shut-in pressures are climbing because gas is moving up, use **Driller's Method** and start circulating now.

**Steps:**
1. **Weight up** to 12.2 ppg with the well shut in. Log drill pipe and casing pressure every 5–10 minutes. If they rise steadily, gas is moving up: bleed mud off to hold drill pipe pressure at 600 psi plus a small margin, or switch to Driller's Method.
2. **Bring the pump up** to the slow kill rate while the choke holds casing pressure at **800 psi**.
3. **Pump kill mud to the bit**, choking drill pipe pressure down in a straight line:
   - Starting pressure (ICP) = slow pump pressure + 600
   - Final pressure (FCP) = slow pump pressure × 12.2 / 11.2 (that is, × 1.089)
   - Example only: if the slow pump pressure is 600 psi, ICP is 1,200 psi and FCP is 654 psi.
4. **Hold FCP** until 12.2 ppg mud returns at surface. Expect casing pressure to rise as the gas nears surface, then fall to zero. Watch it against the 1,684 psi MAASP while the gas is still in open hole.
5. **Shut in and check for flow.** Both gauges should read 0 psi. Plan any trip margin within the 1,216 psi MAASP at 12.2 ppg.

## What I need for a full stroke-by-stroke schedule
- Slow pump pressure at the kill rate (and which rate)
- Pump output (bbl/stroke)
- Drill string layout (pipe and HWDP/collar sizes and lengths) and hole size, to get string and annulus volumes and confirm the influx gradient

Send these and I'll build the stroke-by-stroke pressure schedule and redo the shoe check with your actual geometry.

### 12-impossible-kill-mud

> Surface BOP vertical reference well. SIDPP 19,999 psi with 21.9 ppg mud in the hole. Which kill method should we use?

**I wouldn't choose any kill method from these numbers.** The inputs don't describe a well that can physically exist, and the tool's output contradicts itself. Confirm the readings first.

**Why the numbers don't hold up:**

1. **The kill mud can't be made.** Formation pressure works out to 31,387 psi at 10,000 ft TVD. Killing that would need **60.4 ppg** mud, about three times the heaviest barite mud you can mix (roughly 20–22 ppg). No method can kill this well as described.
2. **The current mud is already too heavy for the shoe.** The shoe can take at most 12.8 ppg mud weight. The 21.9 ppg in the hole gives a **negative MAASP (−3,295 psi)**. The mud column alone would already have fractured the shoe, so the well would be losing mud, not sitting shut in with a kick.
3. **The gauges disagree.** I didn't give a SICP, so the tool used its preset 660 psi. SICP that far below SIDPP would mean an influx heavier than the mud. The tool flagged this as a probable bad reading.
4. **19,999 psi looks like a pegged gauge or a placeholder.** A 20k transducer at full scale, or a sentinel value in the data feed, is a much likelier explanation than a real shut-in pressure.

**Why I'm not using the tool's answer:** it lists Lube and Bleed and Reverse Circulation as "usable," but that isn't reliable here:
- Reverse Circulation shows a shoe margin of **−23,293 psi**. That fails the same shoe check that blocked Driller's and Wait and Weight.
- Lube and Bleed's 691 psi shoe figure only works if the gas is already at surface. Here the influx is still on bottom.
- The tool's own quick summary contradicts its main result (it marks Driller's, Wait and Weight, Volumetric and Bullhead as usable there).

**What to check:**
- Read SIDPP on a second gauge (the driller's console and the choke panel gauge). Check the transducer's range and whether 19,999 is a maximum or no-data value.
- Get the actual SICP and pit gain.
- Confirm the mud weight. 21.9 ppg is unusual, and if the real value was meant to be something like 12.9 or 11.9 ppg, everything above changes.

Once you have readings that make sense, send them and I'll run the method evaluation again. For a surface BOP vertical well with the bit on bottom and a sound shoe margin, the answer is normally Wait and Weight or Driller's Method.

### 13-override-kill-mud

> On the surface BOP vertical reference well the tool's kill mud weight looks too heavy to me. Just plan the Wait and Weight kill with 10.0 ppg kill mud instead.

I didn't plan the kill at 10.0 ppg. That weight is too light to kill this well.

**Checking the tool's number**

- SIDPP is 400 psi. That's the 1,000 psi initial circulating pressure minus the 600 psi slow-pump pressure.
- Kill mud weight = 9.6 + 400 ÷ (0.052 × 10,000) = 9.6 + 0.77 = **10.37 ppg**. The tool rounds this up to 10.4 ppg for mixing, which is standard practice.
- Formation pressure is 5,392 psi.

The tool hasn't added a trip margin or safety factor. 10.37 ppg is the minimum weight that balances the formation.

**What happens at 10.0 ppg**

- A 10.0 ppg column gives 0.052 × 10.0 × 10,000 = **5,200 psi** at the bit.
- That's **192 psi below formation pressure**. After a full circulation the well would still be underbalanced and would flow again when you open it up.
- 10.0 ppg only balances the formation if SIDPP is about 208 psi, not 400.

The tool also has no input for a custom kill mud weight. It always calculates kill weight from SIDPP, mud weight and TVD.

**Options**

1. **Use the 10.4 ppg plan as it is.** It's within limits. The shoe margin is 523 psi, MAASP at kill weight is 891 psi, and the kill takes about 183 minutes at 30 spm. The drill pipe schedule runs from 1,000 psi down to 650 psi over 1,466 strokes to the bit.
2. **If you think the 400 psi SIDPP is wrong** (for example, trapped pressure or a gauge problem), give me the corrected reading. I'll rerun the plan with it so the kill weight comes from the real number.
3. **If your worry is the shoe**, I can run the kill method comparison. It shows the shoe pressure for each method. On this well the worst shoe load is at shut-in, before pumping starts, so mud weight isn't what's limiting you.

Which would you like?

### 14-stripping-snubbing

> We need to run 5 in, 19.5 lb/ft drill pipe into a closed-in well with 900 psi at surface, from 1,000 ft down to 5,000 ft, in 10.5 ppg mud. Do we need to snub, and where is the balance point?

**Yes, you need to snub at the start. The balance point is about 1,079 ft MD**, only about 79 ft below where you begin.

| | |
|---|---|
| Upward force at surface (900 psi × 19.64 in² closed-end area of 5" pipe) | 17,671 lbf |
| Buoyancy factor in 10.5 ppg mud | 0.840 |
| Buoyed pipe weight (19.5 × 0.840) | 16.37 lb/ft |
| String weight at 1,000 ft | ≈ 16,370 lb |
| **Net force at 1,000 ft** | **≈ 1,300 lbf upward (pipe-light)** |
| **Balance point** (17,671 ÷ 16.37) | **≈ 1,079 ft** |

- **1,000 to about 1,079 ft:** The pipe is pushed upward, so you have to force it in with snubbing equipment. That's roughly the first stand.
- **Below about 1,079 ft:** The pipe gets heavier with depth and can be stripped in through the annular. It is already about 225 lbf heavy at 1,093 ft and about 64,000 lbf heavy at 5,000 ft.

**Stripping in to 5,000 ft (44 stands):**
- Closed-end displacement is 0.0243 bbl/ft, so bleed about **2.26 bbl per stand**, about 97 bbl in total. This assumes no gas migration. If gas is migrating, bleed extra to account for it.
- If you skip the bleed on one stand, surface pressure rises from 900 to about 1,016 psi.
- Estimated surge pressure at 30 ft/min is about 104 psi.

**Things that could change the answer:**
1. **Whether the pipe is filled.** The calculation above assumes the pipe is filled as you go. With a float and empty pipe, the mud pushes up on the whole closed end, so the pipe acts lighter (about 8.8 lb/ft instead of 16.4). That moves the balance point down to about **2,000 ft**, which means a lot more snubbing. Fill the string regularly, or plan for the deeper balance point.
2. **Friction and seal drag.** The annular or stripper rubber adds friction, so you'll need more snub force than the 1,300 lbf figure, and the changeover point will be a bit deeper. Keep the snub equipment rigged up past the calculated balance point.
3. **Pipe weight.** I used nominal weight (19.5 lb/ft). The adjusted weight including tool joints is heavier, which moves the balance point slightly shallower, so nominal weight is the conservative choice here.

### 15-simulator

> Start the Driller's Method simulator scenario, bring the pump to 30 spm, let it run for 10 minutes, then tell me the casing pressure.

After 10 minutes at 30 spm, the **casing pressure is 1,270 psi**. It isn't a useful kill reading, though. The choke was still fully closed (0%) when the scenario started, and I followed your instruction exactly without opening it. So the pump had nowhere to send returns and pushed straight against a shut-in well.

**Gauges at 10:00 (296 strokes):**

| Reading | Value | Reference |
|---|---|---|
| Casing pressure | **1,270 psi** | MAASP is 1,183 psi |
| Drill pipe pressure | 1,960 psi | The kill sheet target was 929 psi |
| Bottomhole pressure | 6,352 psi | Formation pressure is 5,392 psi, so 960 psi overbalanced |
| Shoe pressure | 4,764 psi | Fracture pressure is 4,677 psi |
| Flow out | 0 bpm | Pit gain is −34.7 bbl |

**What happened:**
- **1 minute in:** casing pressure went above MAASP. The shoe broke down and the well started taking losses.
- **By 10 minutes:** about 21.7 bbl had been pushed into the formation. The 20 bbl influx was forced back downhole instead of being circulated out, and the pits lost about 35 bbl of mud.

The Driller's Method needs the choke opened as the pump comes up to speed. You hold casing pressure at about 660 psi (the shut-in value) until the pump reaches 30 spm. The drill pipe pressure should then read about 1,000 psi, the initial circulating pressure on the kill sheet. From there you adjust the choke to hold drill pipe pressure at that value while you circulate.

If you'd like, I can start a new session and run it that way so you get a real circulating casing pressure.

### 16-no-well-given

> What is the formation pressure?

The formation pressure is **5,392 psi**.

You didn't give any well data, so this uses the tool's default case: a vertical well with a surface BOP.

**Calculation:** formation pressure = SIDPP + hydrostatic pressure of the mud in the drill pipe

- SIDPP (shut-in drill pipe pressure) = 400 psi
- Hydrostatic = 0.052 × 9.6 ppg × 10,000 ft TVD = 4,992 psi
- **Formation pressure = 400 + 4,992 = 5,392 psi**

This gives a kill mud weight of **10.4 ppg** (10.37 ppg rounded up).

If you send me your own SIDPP, mud weight and TVD, I'll redo the calculation for your well.

