//! Bit numbers of the game's `Status.json` `Flags` and `Flags2` fields, as documented by Frontier.
//! Use these with [`is_set`] and [`any_set`] instead of writing bit numbers by hand.

/// Whether bit `bit` is set in a `Flags` or `Flags2` value.
pub fn is_set(value: u64, bit: u8) -> bool {
    value & (1 << bit) != 0
}

/// Whether any of `bits` is set in a `Flags` or `Flags2` value.
pub fn any_set(value: u64, bits: &[u8]) -> bool {
    bits.iter().any(|bit| is_set(value, *bit))
}

/// `Flags`.
pub mod flags {
    pub const DOCKED: u8 = 0;
    pub const LANDED: u8 = 1;
    pub const SHIELDS_UP: u8 = 3;
    pub const SUPERCRUISE: u8 = 4;
    pub const FLIGHT_ASSIST_OFF: u8 = 5;
    pub const HARDPOINTS_DEPLOYED: u8 = 6;
    pub const IN_WING: u8 = 7;
    pub const SILENT_RUNNING: u8 = 10;
    pub const FSD_COOLDOWN: u8 = 18;
    pub const FSD_CHARGING: u8 = 17;
    pub const LOW_FUEL: u8 = 19;
    pub const OVERHEATING: u8 = 20;
    pub const HAS_LAT_LONG: u8 = 21;
    pub const IN_DANGER: u8 = 22;
    pub const BEING_INTERDICTED: u8 = 23;
    pub const IN_MAIN_SHIP: u8 = 24;
    pub const IN_FIGHTER: u8 = 25;
    pub const IN_SRV: u8 = 26;
    pub const FSD_JUMP: u8 = 30;
}

/// `Flags2` (Odyssey).
pub mod flags2 {
    pub const ON_FOOT: u8 = 0;
    pub const IN_TAXI: u8 = 1;
    pub const IN_MULTICREW: u8 = 2;
    pub const ON_FOOT_IN_STATION: u8 = 3;
    pub const ON_FOOT_ON_PLANET: u8 = 4;
    pub const ON_FOOT_IN_HANGAR: u8 = 13;
    pub const ON_FOOT_SOCIAL_SPACE: u8 = 14;
    pub const ON_FOOT_EXTERIOR: u8 = 15;
    pub const TELEPRESENCE_MULTICREW: u8 = 17;
    pub const PHYSICAL_MULTICREW: u8 = 18;
    pub const FSD_HYPERDRIVE_CHARGING: u8 = 19;
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bits_match_the_documented_values() {
        assert!(is_set(16777216, flags::IN_MAIN_SHIP));
        assert!(is_set(2097152, flags::HAS_LAT_LONG));
        assert!(is_set(524288, flags2::FSD_HYPERDRIVE_CHARGING));
        assert!(any_set(
            1 << flags::IN_SRV,
            &[flags::IN_FIGHTER, flags::IN_SRV]
        ));
        assert!(!any_set(0, &[flags::DOCKED]));
    }
}
