//! Public entry records check their kind before reading shared flattened fields.

use serde::de::Error;
use serde::{Deserialize, Deserializer};

use crate::public_metadata::CatalogueEntry;
use crate::public_records::{
    CatalogueComponent, CatalogueComponentFields, CatalogueComponentParent,
    CatalogueComponentVariant, CatalogueDocument, CataloguePage, CatalogueRecord, CatalogueScreen,
    CatalogueScreenFields, CatalogueScreenParent, CatalogueScreenVariant, CatalogueUseCase,
    CatalogueVisual, RemovedCatalogueComponent, RemovedCatalogueRecord, RemovedCatalogueScreen,
};

use super::raw::Record;

fn entry<E: Error>(raw: &mut Record) -> Result<CatalogueEntry, E> {
    Ok(CatalogueEntry {
        path: raw.required("path")?,
        previous_path: raw.optional("previousPath")?,
        title: raw.required("title")?,
        tags: raw.required("tags")?,
        details: raw.required("details")?,
        changes: raw.required("changes")?,
    })
}

fn visual<E: Error>(raw: &mut Record) -> Result<CatalogueVisual, E> {
    Ok(CatalogueVisual {
        color_schemes: raw.required("colorSchemes")?,
        views: raw.required("views")?,
    })
}

fn screen<E: Error>(raw: &mut Record) -> Result<CatalogueScreenFields, E> {
    raw.reject(&[
        "slots",
        "suppliedSlots",
        "comparison",
        "documentKey",
        "documentKeys",
        "steps",
    ])?;
    Ok(CatalogueScreenFields {
        kind: raw.required("kind")?,
        entry: entry(raw)?,
        visual: visual(raw)?,
        address: raw.optional("address")?,
        use_case_paths: raw.required("useCasePaths")?,
    })
}

fn component<E: Error>(raw: &mut Record) -> Result<CatalogueComponentFields, E> {
    raw.reject(&[
        "address",
        "useCasePaths",
        "documentKey",
        "documentKeys",
        "steps",
    ])?;
    Ok(CatalogueComponentFields {
        kind: raw.required("kind")?,
        entry: entry(raw)?,
        visual: visual(raw)?,
        slots: raw.required("slots")?,
        supplied_slots: raw.required("suppliedSlots")?,
        story: raw.optional("story")?,
        comparison: raw.required("comparison")?,
    })
}

impl<'de> Deserialize<'de> for CatalogueScreen {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut raw = Record::read(deserializer)?;
        let fields = screen(&mut raw)?;
        if let Some(variant_of) = raw.optional("variantOf")? {
            raw.reject(&["detailId"])?;
            Ok(Self::Variant(CatalogueScreenVariant { fields, variant_of }))
        } else {
            Ok(Self::Parent(CatalogueScreenParent {
                fields,
                detail_id: raw.required("detailId")?,
            }))
        }
    }
}

impl<'de> Deserialize<'de> for CatalogueComponent {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut raw = Record::read(deserializer)?;
        let fields = component(&mut raw)?;
        if let Some(variant_of) = raw.optional("variantOf")? {
            raw.reject(&["detailId"])?;
            Ok(Self::Variant(CatalogueComponentVariant {
                fields,
                variant_of,
            }))
        } else {
            Ok(Self::Parent(CatalogueComponentParent {
                fields,
                detail_id: raw.required("detailId")?,
            }))
        }
    }
}

impl<'de> Deserialize<'de> for CataloguePage {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut raw = Record::read(deserializer)?;
        raw.reject(&[
            "colorSchemes",
            "propSchema",
            "props",
            "controls",
            "views",
            "address",
            "variantOf",
            "useCasePaths",
            "slots",
            "suppliedSlots",
            "comparison",
            "documentKeys",
            "steps",
        ])?;
        Ok(Self {
            kind: raw.required("kind")?,
            entry: entry(&mut raw)?,
            detail_id: raw.required("detailId")?,
        })
    }
}

impl<'de> Deserialize<'de> for CatalogueDocument {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut raw = Record::read(deserializer)?;
        raw.reject(&[
            "propSchema",
            "props",
            "controls",
            "views",
            "address",
            "variantOf",
            "useCasePaths",
            "slots",
            "suppliedSlots",
            "comparison",
            "documentKey",
            "steps",
        ])?;
        Ok(Self {
            kind: raw.required("kind")?,
            entry: entry(&mut raw)?,
            detail_id: raw.required("detailId")?,
            color_schemes: raw.required("colorSchemes")?,
        })
    }
}

impl<'de> Deserialize<'de> for CatalogueUseCase {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut raw = Record::read(deserializer)?;
        raw.reject(&[
            "colorSchemes",
            "propSchema",
            "props",
            "controls",
            "views",
            "address",
            "variantOf",
            "useCasePaths",
            "slots",
            "suppliedSlots",
            "comparison",
            "documentKey",
            "documentKeys",
        ])?;
        Ok(Self {
            kind: raw.required("kind")?,
            entry: entry(&mut raw)?,
            detail_id: raw.required("detailId")?,
            steps: raw.required("steps")?,
        })
    }
}

impl<'de> Deserialize<'de> for CatalogueRecord {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let raw = Record::read(deserializer)?;
        match raw.kind()? {
            "screen" => Ok(Self::Screen(raw.decode()?)),
            "component" => Ok(Self::Component(raw.decode()?)),
            "page" => Ok(Self::Page(raw.decode()?)),
            "document" => Ok(Self::Document(raw.decode()?)),
            "use-case" => Ok(Self::UseCase(raw.decode()?)),
            kind => Err(D::Error::unknown_variant(
                kind,
                &["screen", "component", "page", "document", "use-case"],
            )),
        }
    }
}

impl<'de> Deserialize<'de> for RemovedCatalogueRecord {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let mut raw = Record::read(deserializer)?;
        match raw.kind()? {
            "screen" => Ok(Self::Screen(RemovedCatalogueScreen {
                fields: screen(&mut raw)?,
                detail_id: raw.required("detailId")?,
                variant_of: raw.optional("variantOf")?,
            })),
            "component" => Ok(Self::Component(RemovedCatalogueComponent {
                fields: component(&mut raw)?,
                detail_id: raw.required("detailId")?,
                variant_of: raw.optional("variantOf")?,
            })),
            "page" => Ok(Self::Page(raw.decode()?)),
            "document" => Ok(Self::Document(raw.decode()?)),
            "use-case" => Ok(Self::UseCase(raw.decode()?)),
            kind => Err(D::Error::unknown_variant(
                kind,
                &["screen", "component", "page", "document", "use-case"],
            )),
        }
    }
}
