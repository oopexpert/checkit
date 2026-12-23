package de.oopexpert.checkit.domain.shared;

/**
 * Zentrale Fehlercodes, die an den Client ausgeliefert werden. Der Wert einer Konstante ist
 * immer ihr eigener Name; das Frontend uebersetzt dieselben Zeichenketten ueber i18n.
 * Nicht instanziierbar, kein oopdi-Bean.
 */
public final class ErrorCodes {

    // Allgemein
    public static final String BAD_REQUEST = "BAD_REQUEST";
    public static final String CONFLICT = "CONFLICT";
    public static final String FORBIDDEN = "FORBIDDEN";
    public static final String INTERNAL_ERROR = "INTERNAL_ERROR";
    public static final String INVALID = "INVALID";
    public static final String METHOD_NOT_ALLOWED = "METHOD_NOT_ALLOWED";
    public static final String NOT_FOUND = "NOT_FOUND";
    public static final String PAYLOAD_TOO_LARGE = "PAYLOAD_TOO_LARGE";
    public static final String SERVICE_UNAVAILABLE = "SERVICE_UNAVAILABLE";
    public static final String UNSUPPORTED_MEDIA_TYPE = "UNSUPPORTED_MEDIA_TYPE";
    public static final String VALIDATION_FAILED = "VALIDATION_FAILED";

    // Anmeldung und Konto
    public static final String LOGIN_FAILED = "LOGIN_FAILED";
    public static final String PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED";
    public static final String PASSWORD_REQUIRED = "PASSWORD_REQUIRED";
    public static final String PASSWORD_TOO_SHORT = "PASSWORD_TOO_SHORT";
    public static final String PASSWORD_TOO_LONG = "PASSWORD_TOO_LONG";
    public static final String PASSWORD_UNCHANGED = "PASSWORD_UNCHANGED";
    public static final String CURRENT_PASSWORD_REQUIRED = "CURRENT_PASSWORD_REQUIRED";
    public static final String CURRENT_PASSWORD_WRONG = "CURRENT_PASSWORD_WRONG";
    public static final String LAST_ADMINISTRATOR = "LAST_ADMINISTRATOR";
    public static final String OWN_ACCOUNT_PROTECTED = "OWN_ACCOUNT_PROTECTED";
    public static final String SYSTEM_USER_PROTECTED = "SYSTEM_USER_PROTECTED";

    // Sitzung und CSRF
    public static final String CSRF_INVALID = "CSRF_INVALID";
    public static final String NOT_AUTHENTICATED = "NOT_AUTHENTICATED";
    public static final String SESSION_EXPIRED = "SESSION_EXPIRED";

    // Benutzername und Benutzer
    public static final String USERNAME_REQUIRED = "USERNAME_REQUIRED";
    public static final String USERNAME_TOO_SHORT = "USERNAME_TOO_SHORT";
    public static final String USERNAME_TOO_LONG = "USERNAME_TOO_LONG";
    public static final String USERNAME_INVALID_CHARS = "USERNAME_INVALID_CHARS";
    public static final String USERNAME_RESERVED = "USERNAME_RESERVED";
    public static final String USERNAME_UNKNOWN = "USERNAME_UNKNOWN";
    public static final String USERNAME_TAKEN = "USERNAME_TAKEN";
    public static final String USER_NOT_FOUND = "USER_NOT_FOUND";
    public static final String USER_ALREADY_EXISTS = "USER_ALREADY_EXISTS";

    // Mandanten
    public static final String CLIENT_NOT_FOUND = "CLIENT_NOT_FOUND";
    public static final String CLIENT_ALREADY_EXISTS = "CLIENT_ALREADY_EXISTS";

    // Zuordnungen
    public static final String ASSIGNMENT_NOT_FOUND = "ASSIGNMENT_NOT_FOUND";
    public static final String ASSIGNMENT_ALREADY_EXISTS = "ASSIGNMENT_ALREADY_EXISTS";
    public static final String ASSIGNMENT_INCOMPLETE = "ASSIGNMENT_INCOMPLETE";
    public static final String RIGHTS_SETUP_UNAVAILABLE = "RIGHTS_SETUP_UNAVAILABLE";
    public static final String USER_SELECTION_UNAVAILABLE = "USER_SELECTION_UNAVAILABLE";
    public static final String ADMINISTRATOR_CANNOT_ASSOCIATE = "ADMINISTRATOR_CANNOT_ASSOCIATE";
    public static final String ADMINISTRATOR_CANNOT_MANAGE = "ADMINISTRATOR_CANNOT_MANAGE";
    public static final String ASSOCIATE_REQUIRED = "ASSOCIATE_REQUIRED";
    public static final String ASSOCIATE_VIA_MANAGER = "ASSOCIATE_VIA_MANAGER";
    public static final String INSPECTOR_VIA_MANAGER = "INSPECTOR_VIA_MANAGER";

    // Namensregeln (Feldfehler zum Feld "name")
    public static final String NAME_REQUIRED = "NAME_REQUIRED";
    public static final String NAME_INVALID = "NAME_INVALID";
    public static final String NAME_TOO_LONG = "NAME_TOO_LONG";
    public static final String NAME_RESERVED = "NAME_RESERVED";
    public static final String NAME_TAKEN = "NAME_TAKEN";

    // Kategorien
    public static final String CATEGORY_NOT_FOUND = "CATEGORY_NOT_FOUND";
    public static final String CATEGORY_ALREADY_EXISTS = "CATEGORY_ALREADY_EXISTS";
    public static final String CATEGORY_IN_USE = "CATEGORY_IN_USE";
    public static final String CATEGORY_REQUIRED = "CATEGORY_REQUIRED";
    public static final String CATEGORY_UNKNOWN = "CATEGORY_UNKNOWN";

    // Kategorie-Typen
    public static final String CATEGORY_TYPE_NOT_FOUND = "CATEGORY_TYPE_NOT_FOUND";
    public static final String CATEGORY_TYPE_ALREADY_EXISTS = "CATEGORY_TYPE_ALREADY_EXISTS";
    public static final String CATEGORY_TYPE_IN_USE = "CATEGORY_TYPE_IN_USE";
    public static final String CATEGORY_TYPE_UNKNOWN = "CATEGORY_TYPE_UNKNOWN";

    // Pruefelemente
    public static final String CHECK_ELEMENT_NOT_FOUND = "CHECK_ELEMENT_NOT_FOUND";
    public static final String CHECK_ELEMENT_ALREADY_EXISTS = "CHECK_ELEMENT_ALREADY_EXISTS";
    public static final String CHECK_ELEMENT_ALREADY_PRESENT = "CHECK_ELEMENT_ALREADY_PRESENT";

    // Pruefelement-Typen
    public static final String CHECK_ELEMENT_TYPE_NOT_FOUND = "CHECK_ELEMENT_TYPE_NOT_FOUND";
    public static final String CHECK_ELEMENT_TYPE_ALREADY_EXISTS = "CHECK_ELEMENT_TYPE_ALREADY_EXISTS";
    public static final String CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED = "CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED";
    public static final String CHECK_ELEMENT_TYPE_IN_USE = "CHECK_ELEMENT_TYPE_IN_USE";
    public static final String CHECK_ELEMENT_TYPE_REQUIRED = "CHECK_ELEMENT_TYPE_REQUIRED";
    public static final String CHECK_ELEMENT_TYPE_UNKNOWN = "CHECK_ELEMENT_TYPE_UNKNOWN";

    // Pruefeinheiten
    public static final String UNIT_UNDER_TEST_NOT_FOUND = "UNIT_UNDER_TEST_NOT_FOUND";
    public static final String UNIT_UNDER_TEST_ALREADY_EXISTS = "UNIT_UNDER_TEST_ALREADY_EXISTS";
    public static final String UNIT_TOO_LONG = "UNIT_TOO_LONG";
    public static final String UNIT_EXCLUDED = "UNIT_EXCLUDED";

    // Wichtigkeit und Standardmenge
    public static final String IMPORTANCE_REQUIRED = "IMPORTANCE_REQUIRED";
    public static final String IMPORTANCE_OUT_OF_RANGE = "IMPORTANCE_OUT_OF_RANGE";
    public static final String LEVEL_REQUIRED = "LEVEL_REQUIRED";
    public static final String LEVEL_OUT_OF_RANGE = "LEVEL_OUT_OF_RANGE";
    public static final String DEFAULT_QUANTITY_REQUIRED = "DEFAULT_QUANTITY_REQUIRED";
    public static final String DEFAULT_QUANTITY_OUT_OF_RANGE = "DEFAULT_QUANTITY_OUT_OF_RANGE";

    // Pruefprofile und Qualitaetselemente
    public static final String PROFILE_NOT_FOUND = "PROFILE_NOT_FOUND";
    public static final String PROFILE_ALREADY_EXISTS = "PROFILE_ALREADY_EXISTS";
    public static final String PROFILE_REQUIRED = "PROFILE_REQUIRED";
    public static final String PROFILE_NOT_RELEASED = "PROFILE_NOT_RELEASED";
    public static final String PROFILE_RELEASED = "PROFILE_RELEASED";
    public static final String CHANGE_TOKEN_REQUIRED = "CHANGE_TOKEN_REQUIRED";
    public static final String QUALITY_ELEMENT_NOT_FOUND = "QUALITY_ELEMENT_NOT_FOUND";
    public static final String QUALITY_ELEMENT_ALREADY_EXISTS = "QUALITY_ELEMENT_ALREADY_EXISTS";
    public static final String QUALITY_ELEMENT_TYPE_NOT_FOUND = "QUALITY_ELEMENT_TYPE_NOT_FOUND";
    public static final String QUALITY_ELEMENT_TYPE_ALREADY_EXISTS = "QUALITY_ELEMENT_TYPE_ALREADY_EXISTS";
    public static final String QUALITY_ELEMENT_TYPE_IN_USE = "QUALITY_ELEMENT_TYPE_IN_USE";
    public static final String QUALITY_ELEMENT_TYPE_UNKNOWN = "QUALITY_ELEMENT_TYPE_UNKNOWN";

    // Pruefungen und Bewertungen
    public static final String CHECK_NOT_FOUND = "CHECK_NOT_FOUND";
    public static final String CHECK_COMPLETED = "CHECK_COMPLETED";
    public static final String CHECK_NOT_COMPLETED = "CHECK_NOT_COMPLETED";
    public static final String CHECK_ID_IN_USE = "CHECK_ID_IN_USE";
    public static final String CHECK_ITEM_NOT_FOUND = "CHECK_ITEM_NOT_FOUND";
    public static final String ITEM_NOT_RATED = "ITEM_NOT_RATED";
    public static final String NO_REQUIRED_RATINGS = "NO_REQUIRED_RATINGS";
    public static final String QUANTITY_REQUIRED = "QUANTITY_REQUIRED";
    public static final String QUANTITY_MUST_BE_POSITIVE = "QUANTITY_MUST_BE_POSITIVE";
    public static final String QUANTITY_TOO_LARGE = "QUANTITY_TOO_LARGE";
    public static final String QUANTITY_BELOW_VALUES = "QUANTITY_BELOW_VALUES";
    public static final String QUANTITY_NEGATIVE = "QUANTITY_NEGATIVE";
    public static final String VALUE_ABOVE_QUANTITY = "VALUE_ABOVE_QUANTITY";
    public static final String VALUE_NEGATIVE = "VALUE_NEGATIVE";
    public static final String VALUE_NOT_A_NUMBER = "VALUE_NOT_A_NUMBER";
    public static final String TOO_MANY_DECIMALS = "TOO_MANY_DECIMALS";
    public static final String REASON_REQUIRED = "REASON_REQUIRED";
    public static final String REASON_TOO_LONG = "REASON_TOO_LONG";
    public static final String NOT_RATED_REQUIRED = "NOT_RATED_REQUIRED";

    // Versionierung und Veroeffentlichung
    public static final String VERSION_CONFLICT = "VERSION_CONFLICT";
    public static final String NOTHING_TO_RELEASE = "NOTHING_TO_RELEASE";
    public static final String DRAFT_CHANGED = "DRAFT_CHANGED";
    public static final String RELEASE_CONFLICT = "RELEASE_CONFLICT";

    private ErrorCodes() {
    }
}
