package de.oopexpert.checkit.adapters.inbound.http.routing;

import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.config.RoutesConfig;
import io.javalin.http.Handler;

@Injectable
public class ApiAccess {
    public ApiAccess() {
    }
    public void get(RoutesConfig routes, String path, Handler handler) {
        get(routes, path, handler, RouteRole.SESSION_REQUIRED);
    }
    public void get(RoutesConfig routes, String path, Handler handler, RouteRole role) {
        routes.get(path, handler, role);
    }
    public void post(RoutesConfig routes, String path, Handler handler, RouteRole role) {
        routes.post(path, handler, role);
    }
    public void post(RoutesConfig routes, String path, Handler handler) {
        post(routes, path, handler, RouteRole.SESSION_REQUIRED);
    }
    public void put(RoutesConfig routes, String path, Handler handler) {
        put(routes, path, handler, RouteRole.SESSION_REQUIRED);
    }
    public void put(RoutesConfig routes, String path, Handler handler, RouteRole role) {
        routes.put(path, handler, role);
    }
    public void patch(RoutesConfig routes, String path, Handler handler, RouteRole role) {
        routes.patch(path, handler, role);
    }
    public void patch(RoutesConfig routes, String path, Handler handler) {
        patch(routes, path, handler, RouteRole.SESSION_REQUIRED);
    }
    public void delete(RoutesConfig routes, String path, Handler handler, RouteRole role) {
        routes.delete(path, handler, role);
    }
    public void delete(RoutesConfig routes, String path, Handler handler) {
        delete(routes, path, handler, RouteRole.SESSION_REQUIRED);
    }
}
