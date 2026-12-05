package de.oopexpert.checkit.adapters.inbound.http;

import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.config.RoutesConfig;
import io.javalin.http.Handler;

@Injectable
public class ApiAccess {
    public ApiAccess() {
    }
    public void get(RoutesConfig routes, String path, Handler handler, RouteRole role) {
        routes.get(path, handler, role);
    }
    public void post(RoutesConfig routes, String path, Handler handler, RouteRole role) {
        routes.post(path, handler, role);
    }
}
