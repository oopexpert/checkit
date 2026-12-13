package de.oopexpert.checkit.domain.release;

import java.util.List;

public record ProfileContent(List<QualityElementType> qualityElementTypes, List<QualityElement> qualityElements) {

    public ProfileContent {
        qualityElementTypes = List.copyOf(qualityElementTypes);
        qualityElements = List.copyOf(qualityElements);
    }

    public record QualityElementType(long id, String name) { }

    public record QualityElement(long id, long qualityElementTypeId, long categorizedCheckElementTypeId) { }
}
