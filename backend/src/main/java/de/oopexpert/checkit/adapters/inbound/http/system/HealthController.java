package de.oopexpert.checkit.adapters.inbound.http.system;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;

import de.oopexpert.checkit.application.HealthService;
import de.oopexpert.checkit.domain.system.ComponentState;
import de.oopexpert.checkit.domain.system.Overall;
import de.oopexpert.checkit.domain.system.StatusReport;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;
import java.util.Locale;

/**
 * {@code GET /api/health}: anonym, nur Statuswerte. 200 bei Gesamtstatus ok, sonst 503; der Koerper ist in beiden Faellen
 * gleich aufgebaut ({@code {"status":"ok|error","components":{"backend":"ok|unreachable","database":"ok|unreachable"}}}).
 */
@Injectable
public class HealthController {

    public static final String PATH = "/api/health";

    private final HealthService healthService;
    private final JsonSupport json;

    public HealthController(HealthService healthService, JsonSupport json) {
        this.healthService = healthService;
        this.json = json;
    }

    public void health(Context ctx) {
        StatusReport report = healthService.check();
        ctx.status(report.isOk() ? 200 : 503);
        ctx.contentType(JsonSupport.CONTENT_TYPE);
        ctx.result(json.write(HealthResponse.from(report)));
    }

    /** Antwortkoerper laut Statusvertrag; keine weiteren Felder. */
    public record HealthResponse(String status, Components components) {

        public record Components(String backend, String database) {
        }

        static HealthResponse from(StatusReport report) {
            return new HealthResponse(
                    lower(report.overall()),
                    new Components(lower(report.backend()), lower(report.database())));
        }

        private static String lower(Overall overall) {
            return overall.name().toLowerCase(Locale.ROOT);
        }

        private static String lower(ComponentState state) {
            return state.name().toLowerCase(Locale.ROOT);
        }
    }
}
