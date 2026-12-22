package de.oopexpert.checkit.adapters.inbound.http.identity;

import de.oopexpert.checkit.adapters.inbound.http.json.JsonSupport;

import de.oopexpert.checkit.application.PolicyService;
import de.oopexpert.oopdi.annotation.Injectable;
import io.javalin.http.Context;

@Injectable
public class PolicyController {
    private final PolicyService policies;
    private final JsonSupport json;
    public PolicyController(PolicyService policies, JsonSupport json) { this.policies = policies; this.json = json; }
    public void get(Context context) {
        context.contentType(JsonSupport.CONTENT_TYPE).result(json.write(policies.policies()));
    }
}
