import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.*;
import org.springframework.web.bind.annotation.*;
import jakarta.servlet.http.*;
import com.sun.net.httpserver.*;
import java.io.*;
import java.net.*;
import java.util.*;

@SpringBootConfiguration
@EnableAutoConfiguration
@RestController
public class GatewayApplication {
    public static void main(String[] args) throws Exception {
        TokenWise.prepare();
        SpringApplication app=new SpringApplication(GatewayApplication.class);
        app.setDefaultProperties(Map.of("server.address","127.0.0.1","server.port","8787",
            "spring.web.resources.add-mappings","false","server.error.include-message","never"));
        app.run(args);
    }

    @RequestMapping("/**")
    public void dispatch(HttpServletRequest req,HttpServletResponse res)throws IOException{
        TokenWise.serve(new Exchange(req,res));
    }

    // Both Java launchers share the same routing, authentication and policy engine.
    static final class Exchange extends HttpExchange {
        final HttpServletRequest req;
        final HttpServletResponse res;
        final Headers input=new Headers(),output=new Headers();
        Exchange(HttpServletRequest req,HttpServletResponse res){
            this.req=req;this.res=res;
            Collections.list(req.getHeaderNames()).forEach(n->input.put(n,Collections.list(req.getHeaders(n))));
        }
        public Headers getRequestHeaders(){return input;}
        public Headers getResponseHeaders(){return output;}
        public URI getRequestURI(){return URI.create(req.getRequestURI());}
        public String getRequestMethod(){return req.getMethod();}
        public HttpContext getHttpContext(){return null;}
        public void close(){}
        public InputStream getRequestBody(){try{return req.getInputStream();}catch(IOException e){throw new UncheckedIOException(e);}}
        public OutputStream getResponseBody(){try{return res.getOutputStream();}catch(IOException e){throw new UncheckedIOException(e);}}
        public void sendResponseHeaders(int status,long length){
            res.setStatus(status);res.setContentLengthLong(length);
            output.forEach((k,v)->v.forEach(value->res.addHeader(k,value)));
        }
        public InetSocketAddress getRemoteAddress(){return new InetSocketAddress(req.getRemoteAddr(),req.getRemotePort());}
        public InetSocketAddress getLocalAddress(){return new InetSocketAddress(req.getLocalAddr(),req.getLocalPort());}
        public int getResponseCode(){return res.getStatus();}
        public String getProtocol(){return req.getProtocol();}
        public Object getAttribute(String key){return req.getAttribute(key);}
        public void setAttribute(String key,Object value){req.setAttribute(key,value);}
        public void setStreams(InputStream i,OutputStream o){throw new UnsupportedOperationException();}
        public HttpPrincipal getPrincipal(){return null;}
    }
}
