"""Subsea well control: what changes when the BOP is on the seabed.

Three things are different from a surface stack, and each one has caught people
out:

**1. The choke line is long and narrow.** On a surface stack the choke line is
a few tens of feet. On a subsea well it runs the full water depth in a
2-3 inch line. Circulating through it costs real friction pressure -- often
hundreds of psi -- and that friction acts on the annulus, so it lands directly
on the formation. Kill pressures must be corrected for it or the well is
over-pressured for the whole kill.

**2. The reference depth is the seabed, not the rig floor.** The BOP is at the
mudline. Between the mudline and the rig floor there is water and air gap, not
formation. MAASP and shoe calculations reference the true vertical depths of
the wellhead and shoe, and the seawater column above the mudline is part of the
pressure balance.

**3. The riser can be disconnected.** If the riser is disconnected -- or is
lost -- the mud above the mudline is replaced by seawater, which is much
lighter. Hydrostatic at the formation drops instantly. **Riser margin** is the
extra mud weight that keeps the well overbalanced through a disconnect. On many
deepwater wells carrying full riser margin is impossible because it would
fracture the shoe, and the well is drilled knowingly without it.
"""

from __future__ import annotations

from dataclasses import dataclass

from . import rounding
from .hydrostatics import hydrostatic_pressure
from .rheology import BinghamPlastic, PowerLaw
from .units import PSI_PER_PPG_FT, SEAWATER_PPG


# --------------------------------------------------------------------------
# Rig and water geometry
# --------------------------------------------------------------------------

@dataclass(frozen=True)
class SubseaGeometry:
    """Vertical arrangement of a floating rig over a subsea wellhead.

    All depths are TVD referenced to the rotary table (RKB).

    Attributes:
        air_gap_ft: RKB down to mean sea level.
        water_depth_ft: Sea level down to the mudline.
        seawater_ppg: Seawater density.
    """

    air_gap_ft: float
    water_depth_ft: float
    seawater_ppg: float = SEAWATER_PPG

    @property
    def mudline_tvd_ft(self) -> float:
        """TVD of the mudline (and so of the BOP stack) below RKB."""
        return self.air_gap_ft + self.water_depth_ft

    @property
    def seawater_hydrostatic_psi(self) -> float:
        """Pressure of the seawater column at the mudline, psi."""
        return hydrostatic_pressure(self.seawater_ppg, self.water_depth_ft)


# --------------------------------------------------------------------------
# Choke line friction
# --------------------------------------------------------------------------

def choke_line_friction_estimate(
    length_ft: float,
    inside_diameter_in: float,
    flow_rate_gpm: float,
    model: BinghamPlastic | PowerLaw,
    mud_weight_ppg: float | None = None,
) -> float:
    """Estimated choke line friction at a given rate, psi.

    The choke line is just a pipe, so this uses the pipe friction correlation.

    **Prefer the measured value.** Choke line friction is obtained by taking a
    slow circulating rate reading through the choke line and comparing it with
    the same rate through the riser; the difference is the friction. That
    measurement is part of the pre-drill BOP test programme on every subsea
    well and is far more trustworthy than any correlation.
    """
    if isinstance(model, BinghamPlastic):
        if mud_weight_ppg is None:
            raise ValueError("The Bingham model needs mud_weight_ppg")
        gradient = model.pipe_gradient_psi_per_ft(
            flow_rate_gpm, inside_diameter_in, mud_weight_ppg
        )
    else:
        gradient = model.pipe_gradient_psi_per_ft(flow_rate_gpm, inside_diameter_in)
    return gradient * length_ft


def choke_line_friction_measured(
    scr_through_riser_psi: float, scr_through_choke_line_psi: float
) -> float:
    """Choke line friction from two slow circulating rate readings, psi.

    Take the same rate through the riser and then through the choke line; the
    increase is the friction in the choke line.
    """
    friction = scr_through_choke_line_psi - scr_through_riser_psi
    if friction < 0:
        raise ValueError(
            "Circulating through the choke line read lower than through the "
            "riser, which is not physical. Check which reading is which."
        )
    return friction


def scr_through_riser_from_choke_line(
    scr_through_choke_line_psi: float, choke_line_friction_psi: float
) -> float:
    """Riser-equivalent slow circulating rate pressure, psi.

    A reading taken through the choke line already contains the choke line
    friction. Back it out before building a kill sheet::

        SCR_riser = SCR_choke line - CLFP
    """
    scr = scr_through_choke_line_psi - choke_line_friction_psi
    if scr < 0:
        raise ValueError(
            "Choke line friction is larger than the SCR taken through the "
            "choke line, which is not physical. Check which reading is which."
        )
    return scr


def choke_line_friction_excess(
    static_casing_psi: float, choke_line_friction_psi: float
) -> float:
    """Choke line friction the choke cannot take off, psi.

    The choke can only reduce casing pressure to zero. Whenever the casing
    pressure the well needs (``static_casing_psi``, the reading that would hold
    bottomhole pressure at formation pressure with no friction) is less than
    CLFP, the choke is fully open and the remainder adds to bottomhole and
    shoe pressure::

        excess = max(0, CLFP - static casing pressure)

    Near the end of a subsea kill the static casing pressure falls to zero, so
    the whole of CLFP is on the well.
    """
    return max(0.0, choke_line_friction_psi - static_casing_psi)


def dynamic_casing_pressure(
    static_casing_psi: float, choke_line_friction_psi: float
) -> float:
    """What the choke gauge reads while circulating up the choke line, psi.

    ``= max(0, static casing pressure - CLFP)``. At start-up the static value
    is SICP, so this is SICP - CLFP: the same thing as holding the static kill
    line gauge at SICP.
    """
    return max(0.0, static_casing_psi - choke_line_friction_psi)


def subsea_initial_circulating_pressure(
    sidpp_psi: float,
    scr_through_riser_psi: float,
    choke_line_friction_psi: float,
    sicp_psi: float,
) -> float:
    """ICP for a subsea kill, psi.

    Choke line friction acts on the annulus, so it is taken off the **casing**
    pressure during start-up (dynamic casing pressure = SICP - CLFP, or hold
    the static kill line gauge at SICP). It does not come off the drill pipe
    target, because drill pipe pressure sets bottomhole pressure from the
    string side, where the choke line does not appear::

        ICP = SIDPP + SCR (through the riser)

    If CLFP exceeds SICP the choke cannot take all of it off, and the excess
    lands on the well and on the drill pipe gauge::

        ICP actual = SIDPP + SCR + (CLFP - SICP)

    With only a choke-line SCR, convert it first with
    :func:`scr_through_riser_from_choke_line`.
    """
    return (
        sidpp_psi
        + scr_through_riser_psi
        + choke_line_friction_excess(sicp_psi, choke_line_friction_psi)
    )


# --------------------------------------------------------------------------
# Riser margin
# --------------------------------------------------------------------------

def riser_margin_ppg(
    mud_weight_ppg: float,
    formation_tvd_ft: float,
    geometry: SubseaGeometry,
) -> float:
    """Extra mud weight needed to survive a riser disconnect, ppg.

    With the riser connected, the formation sees a full mud column from RKB::

        P = 0.052 x MW x TVD

    After a disconnect, mud only fills the hole from the mudline down, and
    seawater sits above it::

        P = 0.052 x MW_new x (TVD - air gap - water depth)
          + 0.052 x SW x water depth

    Setting those equal and solving for the mud weight difference gives the
    riser margin.

    On a deepwater well with a shallow shoe this number is often larger than
    the drilling window allows, which is why many deepwater wells run without
    full riser margin and rely on keeping the riser connected instead.
    """
    below_mudline = formation_tvd_ft - geometry.mudline_tvd_ft
    if below_mudline <= 0:
        raise ValueError(
            f"The formation TVD ({formation_tvd_ft:.0f} ft) is at or above the "
            f"mudline ({geometry.mudline_tvd_ft:.0f} ft)"
        )
    required = (
        mud_weight_ppg * formation_tvd_ft
        - geometry.seawater_ppg * geometry.water_depth_ft
    ) / below_mudline
    return required - mud_weight_ppg


def hydrostatic_loss_on_disconnect(
    mud_weight_ppg: float,
    formation_tvd_ft: float,
    geometry: SubseaGeometry,
) -> float:
    """Bottomhole pressure lost when the riser is disconnected, psi.

    If this exceeds the overbalance the well was carrying, disconnecting puts
    the well underbalanced and it will flow.
    """
    connected = hydrostatic_pressure(mud_weight_ppg, formation_tvd_ft)
    below_mudline = formation_tvd_ft - geometry.mudline_tvd_ft
    disconnected = (
        hydrostatic_pressure(mud_weight_ppg, below_mudline)
        + geometry.seawater_hydrostatic_psi
    )
    return connected - disconnected


# --------------------------------------------------------------------------
# Subsea MAASP
# --------------------------------------------------------------------------

def subsea_maasp(
    frac_gradient_ppg: float,
    mud_weight_ppg: float,
    shoe_tvd_ft: float,
) -> int:
    """MAASP for a subsea well, psi, read at the rig floor gauge.

    **Rounded down to a whole psi**, because it is a limit.

    Identical in form to the surface case as long as every depth is a true
    vertical depth below the rotary table and the annulus above the shoe is
    full of mud::

        MAASP = (FG - MW) x 0.052 x TVD_shoe

    The subsea complication is not this formula -- it is that the gauge is at
    the rig floor while the BOP is at the mudline, so the pressure at the stack
    differs from the gauge reading by the hydrostatic of everything in between.
    Use :func:`pressure_at_wellhead` for the stack pressure.
    """
    return rounding.pressure_limit(
        PSI_PER_PPG_FT * (frac_gradient_ppg - mud_weight_ppg) * shoe_tvd_ft
    )


def pressure_at_wellhead(
    surface_gauge_psi: float,
    mud_weight_ppg: float,
    geometry: SubseaGeometry,
) -> float:
    """Pressure at the subsea BOP given the rig floor gauge reading, psi.

    Assumes the choke line (or riser annulus) between the gauge and the stack
    is full of mud. Wellhead equipment ratings are quoted at the stack, so this
    is the conversion needed to check them.
    """
    return surface_gauge_psi + hydrostatic_pressure(
        mud_weight_ppg, geometry.mudline_tvd_ft
    )


@dataclass
class SubseaKillCorrections:
    """The corrections a subsea kill sheet needs on top of a surface one."""

    geometry: SubseaGeometry
    choke_line_friction_psi: float
    mud_weight_ppg: float

    def summary(self) -> dict[str, float]:
        return {
            "Air gap (ft)": round(self.geometry.air_gap_ft, 0),
            "Water depth (ft)": round(self.geometry.water_depth_ft, 0),
            "Mudline TVD below RKB (ft)": round(self.geometry.mudline_tvd_ft, 0),
            "Seawater hydrostatic at mudline (psi)": round(
                self.geometry.seawater_hydrostatic_psi, 0
            ),
            "Choke line friction at kill rate (psi)": round(
                self.choke_line_friction_psi, 0
            ),
        }
