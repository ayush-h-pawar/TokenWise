import com.sun.net.httpserver.*;
import java.io.*;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;

public class TokenWise {
    static final String origin = "http://127.0.0.1:8787";
    static final Map<String,String> files = Map.of("/index.html","text/html","/style.css","text/css","/app.js","text/javascript");
    static final HttpClient client = HttpClient.newHttpClient();
    static String model = System.getenv().getOrDefault("TW_MODEL","llama3.2:1b");
    static String quote(String s) {
        StringBuilder b = new StringBuilder("\"");
        for(char c:s.toCharArray()) {
            if(c<32 || c=='"' || c=='\\') b.append(String.format("\\u%04x",(int)c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
    static String calculate(String csv) {
        long total=0;
        String[] values=csv.split(",",-1);
        for(String value:values) {
            if(!value.trim().matches("[0-9]{1,10}")) throw new IllegalArgumentException();
            total=Math.addExact(total,Long.parseLong(value.trim()));
        }
        return "Total INR "+total+" • "+values.length+" items";
    }
    static void send(HttpExchange x,int status,String type,String body) throws IOException {
        byte[] data=body.getBytes(StandardCharsets.UTF_8);
        x.getResponseHeaders().set("Content-Type",type+"; charset=utf-8");
        x.getResponseHeaders().set("Cache-Control","no-store");
        x.sendResponseHeaders(status,data.length);
        x.getResponseBody().write(data);
    }
    static void serve(HttpExchange x) throws IOException {
        try(x) {
            String path=x.getRequestURI().getPath();
            if(path.equals("/")) path="/index.html";
            var headers=x.getRequestHeaders();
            if(!"127.0.0.1:8787".equals(headers.getFirst("Host"))) {send(x,403,"text/plain","Invalid host");return;}
            if(files.containsKey(path)&&x.getRequestMethod().equals("GET")){
                send(x,200,files.get(path),Files.readString(Path.of("dist"+path)));return;
            }
            if(!x.getRequestMethod().equals("POST")||!"local".equals(headers.getFirst("X-TokenWise"))||!origin.equals(headers.getFirst("Origin"))){
                send(x,403,"text/plain","Local requests only");return;
            }
            byte[] bytes=x.getRequestBody().readNBytes(32769);
            if(bytes.length>32768||bytes.length==0){send(x,400,"application/json","{\"error\":\"Invalid size\"}");return;}
            String input=new String(bytes,StandardCharsets.UTF_8);
            try {
                if(path.equals("/sum")){
                    send(x,200,"application/json",quote(calculate(input)));return;
                }
                if(!path.equals("/generate")){send(x,404,"text/plain","Unknown endpoint");return;}
                boolean chat="chat".equals(System.getenv("TW_PROTOCOL"));
                String url=chat?"http://127.0.0.1:1234/v1/chat/completions":"http://127.0.0.1:11434/api/generate";
                String payload="{\"model\":"+quote(model)+",\"stream\":false,"+
                  (chat?"\"messages\":[{\"role\":\"user\",\"content\":"+quote(input)+"}]":"\"prompt\":"+quote(input))+"}";
                var req=HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(90))
                    .header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(payload)).build();
                var res=client.send(req,HttpResponse.BodyHandlers.ofString());
                send(x,res.statusCode(),"application/json",res.body());
            }catch(IllegalArgumentException e){send(x,400,"application/json","{\"error\":\"Invalid amount\"}");}
            catch(Exception e){send(x,502,"application/json","{\"error\":\"Check local model server and TW_MODEL\"}");}
        }
    }
    public static void main(String[] args) throws Exception {
        if(args.length>0&&args[0].equals("test")){
            if(!calculate("100,200,300").equals("Total INR 600 • 3 items")||!calculate("0").contains("INR 0 "))throw new AssertionError();
            for(String invalid:List.of("-1","2,","1.1","a"))try{calculate(invalid);throw new AssertionError();}catch(IllegalArgumentException expected){}
            System.out.println("6 checks passed");return;
        }
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",8787),16);
        server.createContext("/",TokenWise::serve);
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.start();
        System.out.println(origin);
    }
}
