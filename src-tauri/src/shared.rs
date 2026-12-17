//! `Shared<T>`: a value shared between copies of the state until one of them changes it (copy on write).
//!
//! The projection is cloned for every import batch and turned into JSON for the screens after it. Its large maps
//! (surface bodies, explorer systems, known systems) rarely change in one batch, so they are held in `Shared`: a clone
//! only shares them, writing through `DerefMut` copies the value first if another copy still shares it, and the
//! snapshot stream recognises an unchanged map by its allocation (`same`) instead of serialising and comparing it.
//! Serialisation is transparent: a `Shared<T>` is written and read exactly like a `T`.
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use std::ops::{Deref, DerefMut};
use std::sync::Arc;

#[derive(Debug, Default, PartialEq)]
pub struct Shared<T>(Arc<T>);

impl<T> Shared<T> {
    pub fn new(value: T) -> Self {
        Self(Arc::new(value))
    }
    /// Whether both hold the very same value (not a copy of it): then it is certainly unchanged.
    pub fn same(a: &Self, b: &Self) -> bool {
        Arc::ptr_eq(&a.0, &b.0)
    }
    /// An identity for the held value while it is alive, for caches keyed by `same`.
    pub fn address(&self) -> usize {
        Arc::as_ptr(&self.0) as *const () as usize
    }
}

impl<T> Clone for Shared<T> {
    fn clone(&self) -> Self {
        Self(Arc::clone(&self.0))
    }
}

impl<T> Deref for Shared<T> {
    type Target = T;
    fn deref(&self) -> &T {
        &self.0
    }
}

impl<T: Clone> DerefMut for Shared<T> {
    fn deref_mut(&mut self) -> &mut T {
        Arc::make_mut(&mut self.0)
    }
}

impl<T> From<T> for Shared<T> {
    fn from(value: T) -> Self {
        Self::new(value)
    }
}

impl<T: Serialize> Serialize for Shared<T> {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        self.0.serialize(serializer)
    }
}

impl<'de, T: Deserialize<'de>> Deserialize<'de> for Shared<T> {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        T::deserialize(deserializer).map(Self::new)
    }
}

#[cfg(test)]
mod tests {
    use super::Shared;
    use std::collections::BTreeMap;

    #[test]
    fn copies_share_until_one_is_changed_and_serialise_like_the_value() {
        let mut a: Shared<BTreeMap<String, u32>> = Shared::default();
        a.insert("x".into(), 1);
        let mut b = a.clone();
        assert!(Shared::same(&a, &b));
        b.insert("y".into(), 2);
        assert!(!Shared::same(&a, &b));
        assert_eq!(a.len(), 1);
        assert_eq!(b.len(), 2);
        assert_eq!(serde_json::to_string(&b).unwrap(), r#"{"x":1,"y":2}"#);
        let back: Shared<BTreeMap<String, u32>> = serde_json::from_str(r#"{"x":1}"#).unwrap();
        assert_eq!(*back, *a);
    }
}
