# A recorded MCP session

One real session, recorded 2026-12-15 with `scripts/record_mcp_session.py`. Headless Claude Code (claude-opus-5-5) had the wellcontrol MCP server as its only tool, with the answer guard on. **Nothing below is edited.** Tool inputs and results are shown in full.

## The question

> We've taken a kick. Surface BOP, vertical well, TD 10,500 ft. 9-5/8 in casing, 8.835 in ID, shoe at 7,500 ft, leak-off test 15.0 ppg EMW. 8-1/2 in open hole. 5 in drill pipe, 4.276 in ID, with 700 ft of 6-1/2 in x 2-13/16 in collars. Triplex pump, 6 in liners, 12 in stroke. SCR 500 psi at 30 spm. Shut in: SIDPP 480 psi, SICP 650 psi, 18 bbl pit gain, 10.4 ppg mud. Which kill method should we use, and give me the kill sheet numbers.

## Tool calls

### 1. `evaluate_kill_methods`

Input:

```json
{
  "well": {
    "name": "User well",
    "bop": "surface",
    "sidpp_psi": 480,
    "sicp_psi": 650,
    "pit_gain_bbl": 18,
    "mud_weight_ppg": 10.4,
    "scr_psi": 500,
    "scr_spm": 30,
    "total_depth_md_ft": 10500,
    "shoe_md_ft": 7500,
    "frac_gradient_ppg": 15,
    "casing_id_in": 8.835,
    "open_hole_id_in": 8.5,
    "drill_pipe_od_in": 5,
    "drill_pipe_id_in": 4.276,
    "collar_od_in": 6.5,
    "collar_id_in": 2.8125,
    "collar_length_ft": 700,
    "pump_liner_id_in": 6,
    "pump_stroke_length_in": 12
  },
  "detail": "full"
}
```

<details><summary>Result</summary>

```json
{
  "well_basis": {
    "reference_well": null,
    "label": "User well",
    "is_your_well": true,
    "note": "Built from the well you described. Trajectory was classified from the survey as vertical. Values listed under assumed were not given and were filled in; everything else is yours.",
    "assumed": {
      "pump_efficiency": 0.95,
      "drill_pipe_weight_lb_per_ft": 19.5
    },
    "geometry": {
      "hole_md_ft": 10500,
      "hole_tvd_ft": 10500,
      "bit_md_ft": 10500,
      "bit_tvd_ft": 10500,
      "shoe_md_ft": 7500,
      "shoe_tvd_ft": 7500
    }
  },
  "input_warnings": [
    "No pump_efficiency given: 0.95 was assumed.",
    "No drill_pipe_weight_lb_per_ft given: 19.5 was assumed."
  ],
  "feasibility_blockers": [],
  "configuration": {
    "key": "surface_vertical",
    "label": "Surface BOP - Vertical",
    "bop": "surface",
    "trajectory": "vertical",
    "hole_md_ft": 10500,
    "hole_tvd_ft": 10500,
    "bit_md_ft": 10500,
    "bit_tvd_ft": 10500,
    "shoe_tvd_ft": 7500
  },
  "shut_in_essentials": {
    "original_mud_weight_ppg": 10.4,
    "kill_mud_weight_ppg": 11.3,
    "sidpp_psi": 480,
    "sicp_psi": 650,
    "pit_gain_bbl": 18,
    "formation_pressure_psi": 6158.4,
    "maasp_psi": 1794,
    "shoe_fracture_pressure_psi": 5850,
    "influx_gradient_psi_per_ft": 0.266,
    "influx_density_ppg": 5.11,
    "influx_gradient_from_readings": true
  },
  "usable_methods": [
    "drillers",
    "wait_and_weight",
    "volumetric",
    "lube_and_bleed",
    "reverse",
    "bullhead"
  ],
  "blocked_methods": [
    "stripping"
  ],
  "methods": {
    "drillers": {
      "name": "Driller's Method",
      "usable": true,
      "blockers": [],
      "warnings": [],
      "peak_shoe_pressure_psi": 4708,
      "shoe_fracture_pressure_psi": 5850,
      "shoe_margin_psi": 1142,
      "summary": "Circulate the influx out with the mud already in the hole, then weight up and circulate again to displace to kill mud.",
      "circulates": true,
      "headline_metrics": {
        "Original mud weight (ppg)": 10.4,
        "Kill mud weight, calculated (ppg)": 11.279,
        "Kill mud weight, as mixed (ppg)": 11.3,
        "Formation pressure (psi)": 6158,
        "Bit MD / TVD (ft)": "10500 / 10500",
        "Influx density (ppg)": 5.11,
        "SCR at kill rate (psi)": 500,
        "ICP (psi)": 980,
        "FCP (psi)": 543,
        "Pressure per step, 10 steps (psi)": 43,
        "String volume (bbl)": 179.4,
        "Annulus volume (bbl)": 512.5,
        "Strokes to bit": 1800,
        "Strokes bit to surface": 5140,
        "MAMW at shoe (ppg)": 15,
        "MAASP at kill mud weight (psi)": 1443,
        "Total strokes (both circulations)": 12078,
        "Peak shoe pressure (psi)": 4708,
        "Shoe at shut-in (psi)": 4706,
        "Peak shoe while circulating (psi)": 4708,
        "Worst moment": "while circulating",
        "Shoe fracture pressure (psi)": 5850,
        "Margin at shoe (psi)": 1142
      }
    },
    "wait_and_weight": {
      "name": "Wait and Weight",
      "usable": true,
      "blockers": [],
      "warnings": [
        "The well sits shut in while the mud is weighted up. If gas is migrating, surface pressure will climb throughout that wait. Check the time to weight up against the migration rate."
      ],
      "peak_shoe_pressure_psi": 4708,
      "shoe_fracture_pressure_psi": 5850,
      "shoe_margin_psi": 1142,
      "summary": "Weight the mud up with the well shut in, then kill it in one circulation. Also called the Engineer's Method.",
      "circulates": true,
      "headline_metrics": {
        "Original mud weight (ppg)": 10.4,
        "Kill mud weight, calculated (ppg)": 11.279,
        "Kill mud weight, as mixed (ppg)": 11.3,
        "Formation pressure (psi)": 6158,
        "Bit MD / TVD (ft)": "10500 / 10500",
        "Influx density (ppg)": 5.11,
        "SCR at kill rate (psi)": 500,
        "ICP (psi)": 980,
        "FCP (psi)": 543,
        "Pressure per step, 10 steps (psi)": 43,
        "String volume (bbl)": 179.4,
        "Annulus volume (bbl)": 512.5,
        "Strokes to bit": 1800,
        "Strokes bit to surface": 5140,
        "MAMW at shoe (ppg)": 15,
        "MAASP at kill mud weight (psi)": 1443,
        "Total strokes": 6939,
        "Time at kill rate (min)": 231,
        "Peak shoe pressure (psi)": 4708,
        "Shoe at shut-in (psi)": 4706,
        "Peak shoe while circulating (psi)": 4708,
        "Worst moment": "while circulating",
        "Shoe fracture pressure (psi)": 5850,
        "Margin at shoe (psi)": 1142
      }
    },
    "volumetric": {
      "name": "Volumetric Method",
      "usable": true,
      "blockers": [],
      "warnings": [],
      "peak_shoe_pressure_psi": 4803,
      "shoe_fracture_pressure_psi": 5850,
      "shoe_margin_psi": 1047,
      "summary": "Hold bottomhole pressure roughly constant while gas migrates, by bleeding measured volumes of mud to let it expand. Used when the well cannot be circulated.",
      "circulates": false,
      "headline_metrics": {
        "Mud weight (ppg)": 10.4,
        "Formation pressure (psi)": 6158,
        "Safety margin (psi)": 100,
        "Working margin per cycle (psi)": 100,
        "Target bottomhole pressure (psi)": 6258,
        "Initial SICP (psi)": 650,
        "Annular capacity at surface (bbl/ft)": 0.05154,
        "Bleed volume per cycle (bbl)": 9.5,
        "Total mud to bleed (bbl)": 65.8,
        "Approximate cycles to surface": 7,
        "Peak casing pressure (psi)": 1061,
        "Gas volume at surface (bbl)": 83.8,
        "MAASP (psi)": 1794,
        "Peak shoe pressure (psi)": 4803
      }
    },
    "stripping": {
      "name": "Stripping to Bottom",
      "usable": false,
      "blockers": [
        "The bit is already on bottom (10,500 ft of 10,500 ft). There is nothing to strip, and the well can be circulated -- use Driller's Method or Wait and Weight instead."
      ],
      "warnings": [],
      "peak_shoe_pressure_psi": null,
      "shoe_fracture_pressure_psi": 5850,
      "shoe_margin_psi": null,
      "summary": "Run pipe back to bottom through closed BOPs, bleeding the pipe displacement to hold bottomhole pressure constant. Restores the circulation path so the well can then be killed conventionally.",
      "circulates": false,
      "headline_metrics": {
        "Bit depth (ft MD)": 10500
      }
    },
    "lube_and_bleed": {
      "name": "Lube and Bleed",
      "usable": true,
      "blockers": [],
      "warnings": [
        "This method assumes the gas has already reached surface -- normally after the Volumetric Method, or after migration in a shut-in well. If the influx is still downhole, it is not yet applicable.",
        "Mud must fall through the gas under gravity between pumping and bleeding. Allow real waiting time -- typically 15-30 minutes per cycle. Bleeding before the mud has fallen simply vents the mud back out."
      ],
      "peak_shoe_pressure_psi": 3045,
      "shoe_fracture_pressure_psi": 5850,
      "shoe_margin_psi": 2805,
      "summary": "With gas at surface and no way to circulate, pump measured volumes of mud in, let them fall through the gas, then bleed gas off. Repeat until the well is full of mud and dead.",
      "circulates": false,
      "headline_metrics": {
        "Mud weight for lubrication (ppg)": 11.3,
        "Starting surface pressure (psi)": 650,
        "Estimated gas volume at surface (bbl)": 167.2,
        "Lube volume per cycle (bbl)": 5,
        "Pressure drop per cycle (psi)": 57,
        "Pressure rise on pumping in (psi)": 670,
        "Cycles to zero surface pressure": 12,
        "Total mud to lubricate (bbl)": 60,
        "MAASP (psi)": 1794
      }
    },
    "reverse": {
      "name": "Reverse Circulation",
      "usable": true,
      "blockers": [],
      "warnings": [
        "A float valve in the string makes reverse circulation impossible -- it will not let fluid pass upward. Confirm the string is open, or that a ported/circulating sub is fitted, before planning on this.",
        "The measured slow circulating rate was taken circulating forward. Friction in reverse is different -- the flow areas are swapped -- so the pressures here are estimates. Establish a reverse rate before relying on them.",
        "Cuttings and solids flowing backward can plug the bit nozzles. If the bit plugs mid-kill there is no circulation path at all.",
        "Gas expanding inside the small bore of the drill pipe reaches high velocities and pressures. Check the drill pipe pressure rating and the surface returns equipment."
      ],
      "peak_shoe_pressure_psi": 4536,
      "shoe_fracture_pressure_psi": 5850,
      "shoe_margin_psi": 1314,
      "summary": "Pump down the annulus and return up the drill string. The influx comes up the inside of the pipe instead of past the casing shoe, and reaches surface far sooner because the string holds much less volume.",
      "circulates": true,
      "headline_metrics": {
        "Original mud weight (ppg)": 10.4,
        "Kill mud weight (ppg)": 11.3,
        "Formation pressure (psi)": 6158,
        "String volume (bbl)": 179.4,
        "Annulus volume (bbl)": 512.5,
        "Strokes for influx to surface (reverse)": 1170,
        "Strokes if circulated forward": 5139,
        "Strokes saved": 3340,
        "Starting drill pipe choke pressure (psi)": 873,
        "Peak drill pipe choke pressure (psi)": 1162,
        "Peak influx volume in string (bbl)": 1372.5,
        "Peak shoe pressure (psi)": 4536,
        "Shoe fracture pressure (psi)": 5850
      }
    },
    "bullhead": {
      "name": "Bullheading",
      "usable": true,
      "blockers": [],
      "warnings": [
        "The formation must accept fluid. A tight or damaged zone will not take the influx, and the pressure simply builds until something else breaks -- usually the shoe.",
        "There are no returns, so there is no way to confirm what is happening downhole. Success is inferred from the pressure behaviour alone.",
        "Gas can channel upward past the mud being pumped down rather than being pushed back. The heavier the mud and the slower the rate, the worse this gets.",
        "The shoe is well above the kicking formation. Bullheading raises pressure on the whole open hole, and the shoe is usually the weakest point -- it may break down before the kicking formation accepts fluid."
      ],
      "peak_shoe_pressure_psi": 4906,
      "shoe_fracture_pressure_psi": 5850,
      "shoe_margin_psi": 944,
      "summary": "Pump the influx back into the formation. Nothing returns to surface. Used when circulating is impossible or unacceptable.",
      "circulates": false,
      "headline_metrics": {
        "Kill mud weight (ppg)": 11.3,
        "Formation pressure (psi)": 6158,
        "Injection margin (psi)": 200,
        "Target bottomhole pressure (psi)": 6358,
        "Starting surface pressure (psi)": 850,
        "Final surface pressure (psi)": 189,
        "Volume to pump (bbl)": 512.5,
        "Strokes to pump": 5139,
        "Peak shoe pressure (psi)": 4906,
        "Shoe fracture pressure (psi)": 5850,
        "Margin at shoe (psi)": 944
      }
    }
  },
  "quick_applicability": {
    "drillers": {
      "usable": true,
      "blocker_count": 0,
      "warning_count": 0
    },
    "wait_and_weight": {
      "usable": true,
      "blocker_count": 0,
      "warning_count": 1
    },
    "volumetric": {
      "usable": true,
      "blocker_count": 0,
      "warning_count": 0
    },
    "stripping": {
      "usable": false,
      "blocker_count": 1,
      "warning_count": 0
    },
    "lube_and_bleed": {
      "usable": true,
      "blocker_count": 0,
      "warning_count": 2
    },
    "reverse": {
      "usable": true,
      "blocker_count": 0,
      "warning_count": 4
    },
    "bullhead": {
      "usable": true,
      "blocker_count": 0,
      "warning_count": 4
    }
  },
  "meta": {
    "tool": "evaluate_kill_methods",
    "library_version": "0.1.0",
    "git_sha": "4d02b6e"
  }
}
```

</details>

### 2. `plan_well_kill`

Input:

```json
{
  "well": {
    "name": "User well",
    "bop": "surface",
    "sidpp_psi": 480,
    "sicp_psi": 650,
    "pit_gain_bbl": 18,
    "mud_weight_ppg": 10.4,
    "scr_psi": 500,
    "scr_spm": 30,
    "total_depth_md_ft": 10500,
    "shoe_md_ft": 7500,
    "frac_gradient_ppg": 15,
    "casing_id_in": 8.835,
    "open_hole_id_in": 8.5,
    "drill_pipe_od_in": 5,
    "drill_pipe_id_in": 4.276,
    "collar_od_in": 6.5,
    "collar_id_in": 2.8125,
    "collar_length_ft": 700,
    "pump_liner_id_in": 6,
    "pump_stroke_length_in": 12
  },
  "method_key": "wait_and_weight"
}
```

<details><summary>Result</summary>

```json
{
  "well_basis": {
    "reference_well": null,
    "label": "User well",
    "is_your_well": true,
    "note": "Built from the well you described. Trajectory was classified from the survey as vertical. Values listed under assumed were not given and were filled in; everything else is yours.",
    "assumed": {
      "pump_efficiency": 0.95,
      "drill_pipe_weight_lb_per_ft": 19.5
    },
    "geometry": {
      "hole_md_ft": 10500,
      "hole_tvd_ft": 10500,
      "bit_md_ft": 10500,
      "bit_tvd_ft": 10500,
      "shoe_md_ft": 7500,
      "shoe_tvd_ft": 7500
    }
  },
  "input_warnings": [
    "No pump_efficiency given: 0.95 was assumed.",
    "No drill_pipe_weight_lb_per_ft given: 19.5 was assumed."
  ],
  "feasibility_blockers": [],
  "method_key": "wait_and_weight",
  "method_name": "Wait and Weight",
  "usable": true,
  "blockers": [],
  "warnings": [
    "The well sits shut in while the mud is weighted up. If gas is migrating, surface pressure will climb throughout that wait. Check the time to weight up against the migration rate."
  ],
  "summary": {
    "Original mud weight (ppg)": 10.4,
    "Kill mud weight, calculated (ppg)": 11.279,
    "Kill mud weight, as mixed (ppg)": 11.3,
    "Formation pressure (psi)": 6158,
    "Bit MD / TVD (ft)": "10500 / 10500",
    "Influx density (ppg)": 5.11,
    "SCR at kill rate (psi)": 500,
    "ICP (psi)": 980,
    "FCP (psi)": 543,
    "Pressure per step, 10 steps (psi)": 43,
    "String volume (bbl)": 179.4,
    "Annulus volume (bbl)": 512.5,
    "Strokes to bit": 1800,
    "Strokes bit to surface": 5140,
    "MAMW at shoe (ppg)": 15,
    "MAASP at kill mud weight (psi)": 1443,
    "Total strokes": 6939,
    "Time at kill rate (min)": 231,
    "Peak shoe pressure (psi)": 4708,
    "Shoe at shut-in (psi)": 4706,
    "Peak shoe while circulating (psi)": 4708,
    "Worst moment": "while circulating",
    "Shoe fracture pressure (psi)": 5850,
    "Margin at shoe (psi)": 1142
  },
  "peak_shoe_pressure_psi": 4708,
  "shoe_fracture_pressure_psi": 5850,
  "peak_casing": {
    "casing_psi": 1116,
    "at": 4210,
    "x_unit": "Pump strokes",
    "stage": "Single circulation",
    "influx_volume_bbl": 92.7,
    "influx_top_md_ft": 0
  },
  "rounding_overbalance": {
    "psi": 11,
    "note": "Kill mud is mixed at the weight rounded up to 0.1 ppg, which is heavier than the exact balancing weight. This is the extra bottomhole pressure that buys, and why the depth-accurate schedule ends this far below the nominal FCP. Work to FCP."
  },
  "stages": [
    {
      "name": "1. Weight up",
      "description": "With the well shut in, raise the mud weight from 10.4 to 11.3 ppg.",
      "strokes": null,
      "actions": [
        "Mix to 11.30 ppg.",
        "Monitor SIDPP and SICP while waiting. A steady rise means gas is migrating and the wait is costing margin.",
        "Have the drill pipe pressure schedule written out before starting the pump."
      ],
      "table": []
    },
    {
      "name": "2. Bring the pump to kill rate",
      "description": "Bring the pump to 30 spm holding casing pressure constant at 650 psi (SICP).",
      "strokes": null,
      "actions": [
        "Throughout the ramp, keep holding casing pressure constant at 650 psi (SICP).",
        "At kill rate the drill pipe gauge should read 980 psi."
      ],
      "table": []
    },
    {
      "name": "3. Circulate kill mud to the bit",
      "description": "Follow the schedule down from 980 psi to 543 psi over 1799 strokes.",
      "strokes": 1799,
      "actions": [
        "Follow the DRILL PIPE schedule below. Use the choke to make the gauge match.",
        "Casing pressure will rise as gas expands. Ignore it."
      ],
      "table": [
        {
          "Strokes": 0,
          "Volume bbl": 0,
          "Kill mud MD": 0,
          "DP psi": 980
        },
        {
          "Strokes": 180,
          "Volume bbl": 17.9,
          "Kill mud MD": 1010,
          "DP psi": 937
        },
        {
          "Strokes": 360,
          "Volume bbl": 35.9,
          "Kill mud MD": 2021,
          "DP psi": 894
        },
        {
          "Strokes": 540,
          "Volume bbl": 53.8,
          "Kill mud MD": 3031,
          "DP psi": 851
        },
        {
          "Strokes": 720,
          "Volume bbl": 71.8,
          "Kill mud MD": 4041,
          "DP psi": 808
        },
        {
          "Strokes": 900,
          "Volume bbl": 89.7,
          "Kill mud MD": 5051,
          "DP psi": 765
        },
        {
          "Strokes": 1080,
          "Volume bbl": 107.7,
          "Kill mud MD": 6062,
          "DP psi": 722
        },
        {
          "Strokes": 1260,
          "Volume bbl": 125.6,
          "Kill mud MD": 7072,
          "DP psi": 679
        },
        {
          "Strokes": 1440,
          "Volume bbl": 143.6,
          "Kill mud MD": 8082,
          "DP psi": 636
        },
        {
          "Strokes": 1620,
          "Volume bbl": 161.5,
          "Kill mud MD": 9093,
          "DP psi": 593
        },
        {
          "Strokes": 1800,
          "Volume bbl": 179.4,
          "Kill mud MD": 10500,
          "DP psi": 532
        }
      ]
    },
    {
      "name": "4. Circulate to surface",
      "description": "Hold drill pipe pressure at 543 psi until kill mud returns at surface.",
      "strokes": 5139,
      "actions": [
        "Hold 543 psi constant.",
        "The influx reaches surface at 5139 strokes from the start of pumping -- before the kill mud does.",
        "Casing pressure should fall to zero as kill mud fills the annulus.",
        "Shut down, shut in, and check for flow."
      ],
      "table": []
    }
  ],
  "schedule_segments": [
    {
      "component": "Vertical",
      "reason": "start",
      "start_md_ft": 0,
      "end_md_ft": 9800,
      "strokes_in_segment": 1745,
      "start_strokes": 0,
      "end_strokes": 1745,
      "start_drill_pipe_psi": 980,
      "end_drill_pipe_psi": 563.3,
      "psi_per_100_strokes": 23.87,
      "pressure_reverses": false
    },
    {
      "component": "Vertical",
      "reason": "pipe size change",
      "start_md_ft": 9800,
      "end_md_ft": 10500,
      "strokes_in_segment": 54,
      "start_strokes": 1745,
      "end_strokes": 1799,
      "start_drill_pipe_psi": 563.3,
      "end_drill_pipe_psi": 531.9,
      "psi_per_100_strokes": 58.33,
      "pressure_reverses": false
    }
  ],
  "notes": [
    "One circulation instead of two.",
    "The wait to weight up is the cost, and it is only free if gas is not migrating.",
    "Open hole annular volume (126 bbl) is SMALLER than the drill string volume (179 bbl). The influx reaches the shoe before any kill mud gets into the annulus, so Wait and Weight gives no shoe-pressure advantage on this well -- the shoe sees the same as it would under the Driller's Method. It is still one circulation instead of two, and still lowers peak casing pressure.",
    "Short choke line, so choke line friction is negligible and no correction to the circulating pressures is needed.",
    "Gas migrates. Expect shut-in pressures to climb while the well is closed in and not circulating."
  ],
  "meta": {
    "tool": "plan_well_kill",
    "library_version": "0.1.0",
    "git_sha": "4d02b6e"
  }
}
```

</details>

## The answer

## Recommendation: Wait and Weight, with Driller's Method as the fallback

Both circulating methods work on your well and neither is blocked. They give the same peak shoe pressure: **4,708 psi** against a shoe fracture pressure of **5,850 psi**, a margin of **1,142 psi**. The tool notes that your open hole annular volume (126 bbl) is smaller than your drill string volume (179 bbl). That means the influx gets to the shoe before any kill mud enters the annulus, so Wait and Weight doesn't protect the shoe any better here than Driller's would.

Wait and Weight still has two advantages:
- **It needs one circulation instead of two:** 6,939 total strokes compared with 12,078 for Driller's.
- **It gives a lower peak casing pressure.** The peak is **1,116 psi** at about 4,210 strokes, when the influx reaches surface at about 92.7 bbl. That is under MAASP: **1,794 psi** with the current mud and **1,443 psi** once kill mud is in.

**The condition is gas migration.** The well stays shut in while you weight up, so watch SIDPP and SICP during that time. If they climb steadily and the mud will take a while to mix, switch to Driller's Method and start circulating now. The schedule below assumes no migration, because you didn't give a measured rate.

## Kill sheet (Wait and Weight, calculated for your well)

| Item | Value |
|---|---|
| Original mud weight | 10.4 ppg |
| Kill mud weight | 11.279 ppg calculated, **11.3 ppg mixed** |
| Formation pressure | 6,158 psi |
| Influx density (from your readings) | 5.11 ppg |
| MAASP (10.4 ppg / 11.3 ppg) | 1,794 / 1,443 psi |
| SCR at kill rate | 500 psi at 30 spm |
| **ICP** | **980 psi** |
| **FCP** | **543 psi** |
| String volume / strokes to bit | 179.4 bbl / 1,800 strokes |
| Annulus volume / strokes from bit to surface | 512.5 bbl / 5,140 strokes |
| Total strokes / time at kill rate | 6,939 strokes / 231 min |

**Procedure:**
1. Keep the well shut in and weight up to 11.3 ppg.
2. Bring the pump up to 30 spm while holding casing pressure at **650 psi**. Drill pipe pressure should then read **980 psi**.
3. Follow this drill pipe pressure schedule until kill mud reaches the bit:

| Strokes | DP psi | Strokes | DP psi |
|---|---|---|---|
| 0 | 980 | 1,080 | 722 |
| 180 | 937 | 1,260 | 679 |
| 360 | 894 | 1,440 | 636 |
| 540 | 851 | 1,620 | 593 |
| 720 | 808 | 1,800 | 532 |
| 900 | 765 | | |

   The pressure drops by about 23.9 psi per 100 strokes down to 1,745 strokes. In the collars (1,745 to 1,799 strokes) it drops faster, about 58.3 psi per 100 strokes.

4. Once kill mud is at the bit, **hold 543 psi (FCP)** until kill mud comes back at surface. The schedule ends at 532 psi, below FCP, because rounding the mud up to 11.3 ppg adds about 11 psi of overbalance. The tool says to work to FCP.
5. Shut down, shut in and check for flow.

## Before you use these numbers
- **Two values were assumed:** pump efficiency of 0.95 and drill pipe weight of 19.5 lb/ft. Strokes depend on pump efficiency, so if yours is different, give me the real figure and I'll rerun the plan.
- I entered the collar ID of 2-13/16 in as 2.8125 in.
- Stripping is ruled out because the bit is on bottom. Volumetric, lube and bleed, reverse circulation and bullheading are all possible, but none is needed when you can circulate.
- These numbers are a planning aid. Someone competent should check them against the rig's own kill sheet before they're used on the well.

## The answer guard

The guard ran 1 time(s) and blocked 0 draft(s). A block means a figure in the draft answer wasn't in any tool result, and the agent had to fix it before the answer was shown. A warn_user means it gave up after three blocks and warned the reader.


## Cost

Wall time 27 s. Tokens: 4 input, 14151 cache read, 21864 cache write, 2430 output. Claude Code's list-price estimate: $0.23.
