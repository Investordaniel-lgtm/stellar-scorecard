// Demo only: there is no way to replace this contract's code.
#![no_std]
use soroban_sdk::{contract, contractimpl};

#[contract]
pub struct Fixed;

#[contractimpl]
impl Fixed {
    pub fn version() -> u32 {
        1
    }
}
