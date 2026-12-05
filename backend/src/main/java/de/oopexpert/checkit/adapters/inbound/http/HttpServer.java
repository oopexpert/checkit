package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.checkit.adapters.shared.Settings;
import de.oopexpert.checkit.adapters.shared.StartupException;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.Javalin;
import io.javalin.config.JavalinConfig;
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
    static final long MAX_REQUEST_SIZE_BYTES = 32 * 1024;

    private final Settings settings;
    private final HealthController healthController;
    private final ExceptionMapper exceptionMapper;
    private final JsonSupport json;
    private Javalin app;

    public HttpServer(Settings settings, HealthController healthController, ExceptionMapper exceptionMapper, JsonSupport json) {
        this.settings = settings;
        this.healthController = healthController;
        this.exceptionMapper = exceptionMapper;
        this.json = json;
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
        config.http.maxRequestSize = MAX_REQUEST_SIZE_BYTES;
        config.http.strictContentTypes = true;
        config.jsonMapper(json.javalinMapper());

        config.routes.before(ctx -> {
            ctx.header("Cache-Control", "no-store");
            ctx.header("X-Content-Type-Options", "nosniff");
        });
        config.routes.get(HealthController.PATH, healthController::health);
        config.routes.error(404, ctx -> exceptionMapper.handleStatus(ctx, 404));
        config.routes.exception(Exception.class, exceptionMapper::handle);
    }
}
