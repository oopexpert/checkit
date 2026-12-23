package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.adapters.inbound.http.check.CheckController;
import de.oopexpert.checkit.adapters.inbound.http.client.AssociateAssignmentController;
import de.oopexpert.checkit.adapters.inbound.http.client.ClientController;
import de.oopexpert.checkit.adapters.inbound.http.client.InspectorAssignmentController;
import de.oopexpert.checkit.adapters.inbound.http.client.ManagerAssignmentController;
import de.oopexpert.checkit.adapters.inbound.http.client.MyClientsController;
import de.oopexpert.checkit.adapters.inbound.http.client.RecentChangesController;
import de.oopexpert.checkit.adapters.inbound.http.identity.AuthController;
import de.oopexpert.checkit.adapters.inbound.http.identity.PolicyController;
import de.oopexpert.checkit.adapters.inbound.http.identity.UserController;
import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;
import de.oopexpert.checkit.adapters.inbound.http.profile.CheckProfileController;
import de.oopexpert.checkit.adapters.inbound.http.profile.CheckableProfilesController;
import de.oopexpert.checkit.adapters.inbound.http.profile.ProfileReleaseController;
import de.oopexpert.checkit.adapters.inbound.http.profile.QualityElementController;
import de.oopexpert.checkit.adapters.inbound.http.profile.QualityElementTypeController;
import de.oopexpert.checkit.adapters.inbound.http.profile.RequiredRatingsController;
import de.oopexpert.checkit.adapters.inbound.http.routing.ApiAccess;
import de.oopexpert.checkit.adapters.inbound.http.routing.PathParams;
import de.oopexpert.checkit.adapters.inbound.http.routing.RouteRole;
import de.oopexpert.checkit.adapters.inbound.http.schema.CategoryController;
import de.oopexpert.checkit.adapters.inbound.http.schema.CategoryTypeController;
import de.oopexpert.checkit.adapters.inbound.http.schema.CheckElementController;
import de.oopexpert.checkit.adapters.inbound.http.schema.CheckElementTypeController;
import de.oopexpert.checkit.adapters.inbound.http.schema.UnitUnderTestController;
import de.oopexpert.checkit.adapters.inbound.http.security.OriginGuard;
import de.oopexpert.checkit.adapters.inbound.http.security.SecurityContextWrapper;
import de.oopexpert.checkit.adapters.inbound.http.system.HealthController;

import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.adapters.shared.StartupException;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.Javalin;
import io.javalin.config.JavalinConfig;
import java.util.List;
import org.eclipse.jetty.util.thread.QueuedThreadPool;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Huellklasse um den (nicht verwalteten) Javalin-Server (Konvention K7). Javalin 7 verlangt, dass alle Routen und
 * Fehlerhandler im {@code create}-Block registriert werden; die Controller kommen deshalb per Konstruktor.
 */
@Injectable
public class HttpServer {

    private static final Logger LOG = LoggerFactory.getLogger(HttpServer.class);

    static final int THREAD_POOL_SIZE = 16;
    static final long MAX_REQUEST_SIZE_BYTES = JsonSupport.MAX_REQUEST_SIZE_BYTES;

    private final Settings settings;
    private final HealthController healthController;
    private final ExceptionMapper exceptionMapper;
    private final JsonSupport json;
    private final AuthController authController;
    private final PolicyController policyController;
    private final SecurityContextWrapper contextWrapper;
    private final OriginGuard originGuard;
    private final ApiAccess apiAccess;
    private final UserController userController;
    private final ClientController clientController;
    private final CategoryController categoryController;
    private final CheckProfileController checkProfileController;
    private final CheckableProfilesController checkableProfilesController;
    private final CheckController checkController;
    private final ProfileReleaseController profileReleaseController;
    private final QualityElementTypeController qualityElementTypeController;
    private final QualityElementController qualityElementController;
    private final RequiredRatingsController requiredRatingsController;
    private final CheckElementTypeController checkElementTypeController;
    private final UnitUnderTestController unitUnderTestController;
    private final CategoryTypeController categoryTypeController;
    private final CheckElementController checkElementController;
    private final ManagerAssignmentController managerAssignmentController;
    private final InspectorAssignmentController inspectorAssignmentController;
    private final AssociateAssignmentController associateAssignmentController;
    private final MyClientsController myClientsController;
    private final RecentChangesController recentChangesController;
    private Javalin app;

    public HttpServer(Settings settings, HealthController healthController, ExceptionMapper exceptionMapper, JsonSupport json,
            AuthController authController, PolicyController policyController, SecurityContextWrapper contextWrapper,
            OriginGuard originGuard,
            ApiAccess apiAccess, UserController userController, ClientController clientController,
            CategoryController categoryController, CheckProfileController checkProfileController,
            ProfileReleaseController profileReleaseController,
            QualityElementTypeController qualityElementTypeController,
            QualityElementController qualityElementController,
            CheckElementTypeController checkElementTypeController,
            ManagerAssignmentController managerAssignmentController, InspectorAssignmentController inspectorAssignmentController,
            AssociateAssignmentController associateAssignmentController,
            MyClientsController myClientsController, RecentChangesController recentChangesController,
            UnitUnderTestController unitUnderTestController,
            CategoryTypeController categoryTypeController, CheckElementController checkElementController,
            RequiredRatingsController requiredRatingsController, CheckableProfilesController checkableProfilesController,
            CheckController checkController) {
        this.settings = settings;
        this.healthController = healthController;
        this.exceptionMapper = exceptionMapper;
        this.json = json;
        this.authController = authController;
        this.policyController = policyController;
        this.contextWrapper = contextWrapper;
        this.originGuard = originGuard;
        this.apiAccess = apiAccess;
        this.userController = userController;
        this.clientController = clientController;
        this.categoryController = categoryController;
        this.checkProfileController = checkProfileController;
        this.profileReleaseController = profileReleaseController;
        this.qualityElementTypeController = qualityElementTypeController;
        this.qualityElementController = qualityElementController;
        this.checkElementTypeController = checkElementTypeController;
        this.managerAssignmentController = managerAssignmentController;
        this.inspectorAssignmentController = inspectorAssignmentController;
        this.associateAssignmentController = associateAssignmentController;
        this.myClientsController = myClientsController;
        this.recentChangesController = recentChangesController;
        this.unitUnderTestController = unitUnderTestController;
        this.categoryTypeController = categoryTypeController;
        this.checkElementController = checkElementController;
        this.requiredRatingsController = requiredRatingsController;
        this.checkableProfilesController = checkableProfilesController;
        this.checkController = checkController;
    }

    public void start() {
        String host = settings.httpHost();
        int port = settings.httpPort();
        try {
            app = Javalin.create(config -> configure(config, host, port)).start();
        } catch (RuntimeException e) {
            throw new StartupException(
                    "HTTP-Server konnte nicht gestartet werden (" + e.getClass().getSimpleName() + "); Port belegt?");
        }
        LOG.info("HTTP-Server gestartet auf Port {}", app.port());
    }

    /** Tatsaechlicher Port (relevant bei Port 0 in Tests). */
    public int port() {
        return app.port();
    }

    /** Registrierte HTTP-Endpunkte fuer belastbare Routeninventar-Pruefungen. */
    public List<String> registeredRoutes() {
        return app.unsafe.internalRouter.allHttpHandlers().stream()
                .map(route -> route.endpoint.method.name() + " " + route.endpoint.path)
                .toList();
    }

    public void stop() {
        if (app != null) {
            app.stop();
            app = null;
        }
    }

    private void configure(JavalinConfig config, String host, int port) {
        config.startup.showJavalinBanner = false;
        config.jetty.host = host;
        config.jetty.port = port;
        QueuedThreadPool threadPool = new QueuedThreadPool(THREAD_POOL_SIZE);
        threadPool.setName("checkit-http");
        config.jetty.threadPool = threadPool;
        // Javalin's transport ceiling is above the strict application limit enforced after the route guards.
        config.http.maxRequestSize = MAX_REQUEST_SIZE_BYTES * 2;
        // Javalin's strict pre-handler check would reject before authentication/authorization; JsonSupport validates after guards.
        config.http.strictContentTypes = false;
        config.jsonMapper(json.javalinMapper());
        config.router.handlerWrapper(contextWrapper);
        StaticFrontend.configure(config, exceptionMapper);
        config.routes.before(ctx -> {
            ctx.header("Cache-Control", "no-store");
            ctx.header("Content-Security-Policy",
                    "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
            ctx.header("X-Content-Type-Options", "nosniff");
            ctx.header("Referrer-Policy", "no-referrer");
        });
        config.routes.before(originGuard::before);
        apiAccess.get(config.routes, HealthController.PATH, healthController::health, RouteRole.PUBLIC);
        apiAccess.get(config.routes, "/api/policies", policyController::get, RouteRole.PUBLIC);
        apiAccess.get(config.routes, AuthController.SESSION_PATH, authController::session, RouteRole.SESSION_OPTIONAL);
        apiAccess.post(config.routes, AuthController.LOGIN_PATH, authController::login, RouteRole.LOGIN_NO_BIND);
        apiAccess.post(config.routes, AuthController.LOGOUT_PATH, authController::logout, RouteRole.SESSION_OPTIONAL);
        apiAccess.post(config.routes, AuthController.PASSWORD_PATH, authController::changePassword, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, UserController.PATH, userController::list, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, UserController.PATH, userController::create, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, UserController.PATH + "/" + PathParams.USERNAME_SEGMENT, userController::find, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, UserController.PATH + "/" + PathParams.USERNAME_SEGMENT + "/password-reset", userController::resetPassword, RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, UserController.PATH + "/" + PathParams.USERNAME_SEGMENT, userController::delete, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, ManagerAssignmentController.PATH, managerAssignmentController::list,
                RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, ClientController.PATH + "/" + PathParams.CLIENT_SEGMENT + "/manager-candidates",
                managerAssignmentController::candidates, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, ManagerAssignmentController.PATH, managerAssignmentController::assign,
                RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, ManagerAssignmentController.PATH + "/" + PathParams.USERNAME_SEGMENT,
                managerAssignmentController::revoke, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, InspectorAssignmentController.PATH, inspectorAssignmentController::list,
                RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, ClientController.PATH + "/" + PathParams.CLIENT_SEGMENT + "/inspector-candidates",
                inspectorAssignmentController::candidates, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, InspectorAssignmentController.PATH, inspectorAssignmentController::assign,
                RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, InspectorAssignmentController.PATH + "/" + PathParams.USERNAME_SEGMENT,
                inspectorAssignmentController::revoke, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, AssociateAssignmentController.PATH, associateAssignmentController::list,
                RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, ClientController.PATH + "/" + PathParams.CLIENT_SEGMENT + "/associate-candidates",
                associateAssignmentController::candidates, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, AssociateAssignmentController.PATH, associateAssignmentController::assign,
                RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, AssociateAssignmentController.PATH + "/" + PathParams.USERNAME_SEGMENT,
                associateAssignmentController::revoke, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, ClientController.PATH, clientController::list, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, ClientController.PATH, clientController::create, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, ClientController.PATH + "/" + PathParams.NAME_SEGMENT, clientController::find, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, ClientController.PATH + "/" + PathParams.NAME_SEGMENT, clientController::rename, RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, ClientController.PATH + "/" + PathParams.NAME_SEGMENT, clientController::delete, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, CategoryController.PATH, categoryController::list, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, CategoryController.PATH, categoryController::create, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, CategoryController.PATH + "/" + PathParams.CATEGORY_SEGMENT, categoryController::find, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CategoryController.PATH + "/" + PathParams.CATEGORY_SEGMENT, categoryController::rename, RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, CategoryController.PATH + "/" + PathParams.CATEGORY_SEGMENT, categoryController::remove, RouteRole.SESSION_REQUIRED);
        registerProfileRoutes(config);
        registerCheckRoutes(config);
        apiAccess.get(config.routes, CheckElementTypeController.PATH, checkElementTypeController::list, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, CheckElementTypeController.PATH, checkElementTypeController::create, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, CheckElementTypeController.PATH + "/" + PathParams.TYPE_SEGMENT, checkElementTypeController::find, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CheckElementTypeController.PATH + "/" + PathParams.TYPE_SEGMENT, checkElementTypeController::update, RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, CheckElementTypeController.PATH + "/" + PathParams.TYPE_SEGMENT, checkElementTypeController::remove, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, UnitUnderTestController.PATH, unitUnderTestController::list, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, UnitUnderTestController.PATH, unitUnderTestController::create, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, UnitUnderTestController.ITEM_PATH, unitUnderTestController::find, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, UnitUnderTestController.ITEM_PATH, unitUnderTestController::rename, RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, UnitUnderTestController.ITEM_PATH, unitUnderTestController::remove, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, CategoryTypeController.PATH, categoryTypeController::list, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, CategoryTypeController.PATH, categoryTypeController::create, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CategoryTypeController.PATH + "/" + PathParams.TYPE_SEGMENT, categoryTypeController::changeImportance,
                RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, CategoryTypeController.PATH + "/" + PathParams.TYPE_SEGMENT, categoryTypeController::remove,
                RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, CheckElementController.PATH, checkElementController::list, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, CheckElementController.PATH, checkElementController::create, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CheckElementController.PATH + "/" + PathParams.TYPE_SEGMENT, checkElementController::changeDefaultQuantity,
                RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, CheckElementController.PATH + "/" + PathParams.TYPE_SEGMENT, checkElementController::remove,
                RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, MyClientsController.PATH, myClientsController::list, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, MyClientsController.PATH + "/" + PathParams.CLIENT_SEGMENT, myClientsController::find,
                RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, RecentChangesController.PATH, recentChangesController::list,
                RouteRole.SESSION_REQUIRED);
        config.routes.error(404, ctx -> {
            if (exceptionMapper.hasWrittenResponse(ctx)) return;
            if (ctx.path().startsWith(UserController.PATH + "/")) exceptionMapper.handleUserNotFound(ctx);
            else if (ctx.path().startsWith(MyClientsController.PATH + "/")) exceptionMapper.handleClientNotFound(ctx);
            else if (ctx.method().name().equals("DELETE") && isManagerRevokePath(ctx.path())) {
                exceptionMapper.handleAssignmentNotFound(ctx);
            }
            else if (ctx.method().name().equals("DELETE") && isInspectorRevokePath(ctx.path())) {
                exceptionMapper.handleAssignmentNotFound(ctx);
            }
            else if (isClientDetailPath(ctx.path())) {
                exceptionMapper.handleClientNotFound(ctx);
            }
            else if (isCategoryPath(ctx.path())) {
                exceptionMapper.handleCategoryNotFound(ctx);
            }
            else if (isCheckElementTypePath(ctx.path())) {
                if (ctx.path().split("/", -1).length == 6) exceptionMapper.handleCheckElementTypeNotFound(ctx);
                else exceptionMapper.handleStatus(ctx, 404);
            }
            else if (isUnitUnderTestPath(ctx.path())) {
                if (ctx.path().split("/", -1).length == 6) exceptionMapper.handleUnitUnderTestNotFound(ctx);
                else exceptionMapper.handleStatus(ctx, 404);
            }
            else if (ctx.path().startsWith(CheckController.PATH + "/")) exceptionMapper.handleCheckNotFound(ctx);
            else {
                exceptionMapper.handleStatus(ctx, 404);
            }
        });
        config.routes.exception(Exception.class, exceptionMapper::handle);
    }

    private void registerProfileRoutes(JavalinConfig config) {
        apiAccess.get(config.routes, CheckableProfilesController.PATH, checkableProfilesController::list,
                RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, CheckProfileController.PATH, checkProfileController::list, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, CheckProfileController.PATH, checkProfileController::create, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, CheckProfileController.PATH + "/" + PathParams.PROFILE_SEGMENT, checkProfileController::get,
                RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CheckProfileController.PATH + "/" + PathParams.PROFILE_SEGMENT, checkProfileController::rename,
                RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, CheckProfileController.PATH + "/" + PathParams.PROFILE_SEGMENT, checkProfileController::delete,
                RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, ProfileReleaseController.PATH + "/release", profileReleaseController::current,
                RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, ProfileReleaseController.PATH + "/releases", profileReleaseController::release,
                RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, QualityElementTypeController.PATH, qualityElementTypeController::list,
                RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, QualityElementTypeController.PATH, qualityElementTypeController::create,
                RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, QualityElementTypeController.PATH + "/" + PathParams.QUALITY_ELEMENT_TYPE_SEGMENT,
                qualityElementTypeController::get, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, QualityElementTypeController.PATH + "/" + PathParams.QUALITY_ELEMENT_TYPE_SEGMENT,
                qualityElementTypeController::rename, RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, QualityElementTypeController.PATH + "/" + PathParams.QUALITY_ELEMENT_TYPE_SEGMENT,
                qualityElementTypeController::delete, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, QualityElementController.PATH, qualityElementController::matrix,
                RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, QualityElementController.PATH, qualityElementController::create,
                RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, QualityElementController.PATH + "/" + PathParams.CATEGORY_SEGMENT + "/" + PathParams.CHECK_ELEMENT_TYPE_SEGMENT + "/" + PathParams.QUALITY_ELEMENT_TYPE_SEGMENT,
                qualityElementController::delete, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, RequiredRatingsController.PATH, requiredRatingsController::get, RouteRole.SESSION_REQUIRED);
    }

    private void registerCheckRoutes(JavalinConfig config) {
        apiAccess.put(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT, checkController::create, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, CheckController.PATH, checkController::list, RouteRole.SESSION_REQUIRED);
        apiAccess.get(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT, checkController::get, RouteRole.SESSION_REQUIRED);
        apiAccess.post(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT + "/completion", checkController::complete, RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT + "/completion", checkController::reopen, RouteRole.SESSION_REQUIRED);
        apiAccess.delete(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT, checkController::delete, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT + "/units/" + PathParams.UNIT_SEGMENT + "/items/" + PathParams.ITEM_SEGMENT + "/quantity",
                checkController::putQuantity, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT + "/units/" + PathParams.UNIT_SEGMENT + "/items/" + PathParams.ITEM_SEGMENT + "/ratings/" + PathParams.QUALITY_SEGMENT,
                checkController::putRating, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT + "/units/" + PathParams.UNIT_SEGMENT + "/items/" + PathParams.ITEM_SEGMENT + "/ratings/" + PathParams.QUALITY_SEGMENT + "/reason",
                checkController::putRatingReason, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT + "/units/" + PathParams.UNIT_SEGMENT + "/items/" + PathParams.ITEM_SEGMENT + "/ratings/" + PathParams.QUALITY_SEGMENT + "/comment",
                checkController::putRatingNote, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT + "/units/" + PathParams.UNIT_SEGMENT + "/items/" + PathParams.ITEM_SEGMENT + "/ratings",
                checkController::putRatings, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT + "/units/" + PathParams.UNIT_SEGMENT + "/items/" + PathParams.ITEM_SEGMENT + "/reason",
                checkController::putReason, RouteRole.SESSION_REQUIRED);
        apiAccess.put(config.routes, CheckController.PATH + "/" + PathParams.CHECK_SEGMENT + "/units/" + PathParams.UNIT_SEGMENT + "/reason",
                checkController::putUnitReason, RouteRole.SESSION_REQUIRED);
    }

    private static boolean isClientDetailPath(String path) {
        if (!path.startsWith(ClientController.PATH + "/")) return false;
        String[] segments = path.split("/", -1);
        if (segments.length == 4) return true;
        return segments.length == 5 && (segments[4].equals("managers")
                || segments[4].equals("manager-candidates") || segments[4].equals("inspectors")
                || segments[4].equals("inspector-candidates") || segments[4].equals("associates")
                || segments[4].equals("associate-candidates"));
    }

    private static boolean isCategoryPath(String path) {
        String[] segments = path.split("/", -1);
        return (segments.length == 5 || segments.length == 6) && segments[1].equals("api")
                && segments[2].equals("clients") && segments[4].equals("categories");
    }

    private static boolean isCheckElementTypePath(String path) {
        String[] segments = path.split("/", -1);
        return (segments.length == 5 || segments.length == 6) && segments[1].equals("api")
                && segments[2].equals("clients") && segments[4].equals("check-element-types");
    }

    private static boolean isUnitUnderTestPath(String path) {
        String[] segments = path.split("/", -1);
        return (segments.length == 5 || segments.length == 6) && segments[1].equals("api")
                && segments[2].equals("clients") && segments[4].equals("units-under-test");
    }

    private static boolean isManagerRevokePath(String path) {
        String[] segments = path.split("/", -1);
        return segments.length == 6 && segments[1].equals("api") && segments[2].equals("clients")
                && segments[4].equals("managers") && !segments[5].isBlank();
    }

    private static boolean isInspectorRevokePath(String path) {
        String[] segments = path.split("/", -1);
        return segments.length == 6 && segments[1].equals("api") && segments[2].equals("clients")
                && segments[4].equals("inspectors") && !segments[5].isBlank();
    }

}
