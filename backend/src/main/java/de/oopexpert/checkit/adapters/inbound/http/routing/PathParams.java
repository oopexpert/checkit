package de.oopexpert.checkit.adapters.inbound.http.routing;

/**
 * Zentrale Namen der Pfadparameter der HTTP-Routen: je Parameter eine Namenskonstante fuer
 * {@code Context.pathParam} und eine Platzhalterkonstante fuer Pfadvorlagen.
 */
public final class PathParams {

    public static final String CATEGORY = "category";
    public static final String CATEGORY_SEGMENT = "{" + CATEGORY + "}";

    public static final String CHECK = "check";
    public static final String CHECK_SEGMENT = "{" + CHECK + "}";

    public static final String CHECK_ELEMENT_TYPE = "checkElementType";
    public static final String CHECK_ELEMENT_TYPE_SEGMENT = "{" + CHECK_ELEMENT_TYPE + "}";

    public static final String CLIENT = "client";
    public static final String CLIENT_SEGMENT = "{" + CLIENT + "}";

    public static final String ITEM = "item";
    public static final String ITEM_SEGMENT = "{" + ITEM + "}";

    public static final String NAME = "name";
    public static final String NAME_SEGMENT = "{" + NAME + "}";

    public static final String PROFILE = "profile";
    public static final String PROFILE_SEGMENT = "{" + PROFILE + "}";

    public static final String QUALITY = "quality";
    public static final String QUALITY_SEGMENT = "{" + QUALITY + "}";

    public static final String QUALITY_ELEMENT_TYPE = "qualityElementType";
    public static final String QUALITY_ELEMENT_TYPE_SEGMENT = "{" + QUALITY_ELEMENT_TYPE + "}";

    public static final String TYPE = "type";
    public static final String TYPE_SEGMENT = "{" + TYPE + "}";

    public static final String UNIT = "unit";
    public static final String UNIT_SEGMENT = "{" + UNIT + "}";

    public static final String USERNAME = "username";
    public static final String USERNAME_SEGMENT = "{" + USERNAME + "}";

    private PathParams() {
    }
}
