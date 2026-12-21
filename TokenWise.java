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
    static final Map<String,String> files = Map.of("/live.html","text/html","/index.html","text/html","/style.css","text/css","/app.js","text/javascript");
    static final HttpClient client = HttpClient.newHttpClient();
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
    // Restricted JSON reader for non-streaming chat requests and responses.
    static class Json {
        final String s; int i;
        Json(String input){s=input;}
        void space(){while(i<s.length()&&" \r\n\t".indexOf(s.charAt(i))>=0)i++;}
        boolean eat(char c){space();if(i<s.length()&&s.charAt(i)==c){i++;return true;}return false;}
        void require(boolean b){if(!b)throw new IllegalArgumentException();}
        String string(){
            require(eat('"'));var out=new StringBuilder();
            while(i<s.length()){
                char c=s.charAt(i++);
                if(c=='"')return out.toString();
                require(c>=32);
                if(c=='\\'){
                    char e=s.charAt(i++);
                    if(e=='u'){c=(char)Integer.parseInt(s.substring(i,i+4),16);i+=4;}
                    else c="\"\\/\b\f\n\r\t".charAt("\"\\/bfnrt".indexOf(e));
                }
                out.append(c);
            }
            throw new IllegalArgumentException();
        }
        Object value(int depth){
            require(depth<30);space();
            if(eat('{')){
                var o=new LinkedHashMap<String,Object>();
                if(!eat('}')){
                    do{String k=string();require(!o.containsKey(k)&&eat(':'));o.put(k,value(depth+1));}while(eat(','));
                    require(eat('}'));
                }
                return o;
            }
            if(eat('[')){
                var a=new ArrayList<>();
                if(!eat(']')){do{a.add(value(depth+1));}while(eat(','));require(eat(']'));}
                return a;
            }
            if(s.charAt(i)=='"')return string();
            int start=i;
            while(i<s.length()&&",]} \r\n\t".indexOf(s.charAt(i))<0)i++;
            String t=s.substring(start,i);
            return switch(t){case "true"->true;case "false"->false;case "null"->null;
                default->{require(t.matches("-?(0|[1-9][0-9]*)(\\.[0-9]+)?([eE][+-]?[0-9]+)?"));yield new java.math.BigDecimal(t);}};
        }
        Map<?,?> object(){Object obj=value(0);space();require(i==s.length());return (Map<?,?>)obj;}
    }
    static final Path root=Path.of(System.getenv().getOrDefault("TW_HOME",System.getProperty("user.home")+"/.tokenwise"));
    static final java.security.SecureRandom rng=new java.security.SecureRandom();
    static String token(){byte[] b=new byte[32];rng.nextBytes(b);return HexFormat.of().formatHex(b);}
    static byte[] bytes(String s){return s.getBytes(StandardCharsets.UTF_8);}
    static String hash(String s)throws Exception{return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(bytes(s)));}
    static String derive(String pass,String salt)throws Exception{
        var spec=new javax.crypto.spec.PBEKeySpec(pass.toCharArray(),bytes(salt),600000,256);
        return HexFormat.of().formatHex(javax.crypto.SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded());
    }
    record Session(String user,long until){}
    record Result(String body,long tokens,long expires){}
    static Map<String,Session> sessions=new ConcurrentHashMap<>();
    static Map<String,Result> cache=new LinkedHashMap<>();
    static Map<String,Integer> attempts=new HashMap<>();
    static long window;
    static long now(){return System.currentTimeMillis();}
    static String field(Map<?,?> m,String k){
        if(m.get(k) instanceof String v&&!v.isBlank())return v;
        throw new IllegalArgumentException();
    }
    static void reply(HttpExchange x,int status,String data)throws IOException{send(x,status,"application/json",data);}
    static void fail(HttpExchange x,int status,String msg)throws IOException{reply(x,status,"{\"error\":"+quote(msg)+"}");}
    static String cookie(Headers h){
        for(String pair:h.getFirst("Cookie")==null?new String[0]:h.getFirst("Cookie").split("; *"))
            if(pair.startsWith("tw="))return pair.substring(3);
        return "";
    }
    static synchronized void login(HttpExchange x,Map<?,?> body,boolean register)throws Exception{
        String u=field(body,"user").toLowerCase(Locale.ROOT),p=field(body,"password");
        if(!u.matches("[a-z0-9_]{3,32}")||p.length()<12||p.length()>256){fail(x,400,"Use 3–32 letters, digits or underscores and a 12–256 character password.");return;}
        if(now()-window>60000){attempts.clear();window=now();}
        if(attempts.merge(u,1,Integer::sum)>8){fail(x,429,"Try again in one minute.");return;}
        Path f=root.resolve(u+".auth");
        if(register){
            if(Files.exists(f)){fail(x,409,"Username unavailable.");return;}
            String salt=token();
            Files.writeString(f,salt+":"+derive(p,salt),StandardOpenOption.CREATE_NEW);
        }else{
            String[] auth=Files.exists(f)?Files.readString(f).split(":"):new String[]{token(),token()};
            if(!java.security.MessageDigest.isEqual(bytes(derive(p,auth[0])),bytes(auth[1]))){fail(x,401,"Invalid login.");return;}
        }
        attempts.remove(u);
        sessions.remove(cookie(x.getRequestHeaders()));
        String id=token();sessions.put(id,new Session(u,now()+28800000));
        x.getResponseHeaders().add("Set-Cookie","tw="+id+"; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800");
        reply(x,200,"{}");
    }
    static synchronized void key(String u,String raw)throws Exception{
        Path f=root.resolve(u+".key");
        if(raw==null)Files.deleteIfExists(f);
        else {
            Path tmp=Files.createTempFile(root,"key",".tmp");
            Files.writeString(tmp,hash(raw));
            Files.move(tmp,f,StandardCopyOption.REPLACE_EXISTING,StandardCopyOption.ATOMIC_MOVE);
        }
    }
    static String authenticate(String bearer)throws Exception{
        if(bearer==null||!bearer.matches("Bearer tw_[a-z0-9_]{3,32}\\.[0-9a-f]{64}"))return null;
        String raw=bearer.substring(7),u=raw.substring(3,raw.indexOf('.'));
        Path f=root.resolve(u+".key");
        return Files.exists(f)&&java.security.MessageDigest.isEqual(bytes(hash(raw)),bytes(Files.readString(f)))?u:null;
    }

    // Multinomial naive Bayes with add-one smoothing and equal priors.
    static String classify(String text){
        String[] labels={"billing","access","technical"};
        String[] examples={"billing refund charge payment charged invoice duplicate subscription card price paid receipt money fee refund charged",
            "access password login account locked reset credentials authentication sign verification code forgot unlock email password login",
            "technical error crash bug broken app freezes timeout loading slow server fails connection network crash error"};
        Set<String> vocab=new HashSet<>();
        for(String e:examples)vocab.addAll(List.of(e.split(" ")));
        var words=Arrays.stream(text.toLowerCase(Locale.ROOT).split("[^a-z]+")).filter(vocab::contains).toList();
        if(words.isEmpty())return "unsure";
        double best=Double.NEGATIVE_INFINITY;String answer="unsure";
        for(int i=0;i<labels.length;i++){
            var training=List.of(examples[i].split(" "));double score=0;
            for(String w:words)score+=Math.log((Collections.frequency(training,w)+1.0)/(training.size()+vocab.size()));
            if(score>best){best=score;answer=labels[i];}else if(score==best)answer="unsure";
        }
        return answer;
    }
    static Result infer(String provider,String name,String prompt,String txt)throws Exception{
        long expiry=now()+300000;
        if(provider.equals("builtin")||provider.equals("java")){
            String label=provider.equals("java")?calculate(txt.substring(5)):classify(txt);
            return new Result("{\"id\":\"chatcmpl-"+UUID.randomUUID()+"\",\"object\":\"chat.completion\",\"created\":"+now()/1000+
                ",\"model\":"+quote(name)+",\"choices\":[{\"index\":0,\"message\":{\"role\":\"assistant\",\"content\":"+quote(label)+"},\"finish_reason\":\"stop\"}]}",provider.equals("java")?0:-1,expiry);
        }
        int port=provider.equals("ollama")?11434:1234;
        var req=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/v1/chat/completions"))
            .timeout(Duration.ofSeconds(90)).header("Content-Type","application/json").POST(HttpRequest.BodyPublishers.ofString(prompt)).build();
        var res=client.send(req,HttpResponse.BodyHandlers.ofInputStream());
        try(var stream=res.body()){
            if(res.statusCode()!=200)throw new IOException();
            byte[] data=stream.readNBytes(524289);if(data.length>524288)throw new IOException();
            String response=new String(data,StandardCharsets.UTF_8);
            var obj=new Json(response).object();
            var choice=(Map<?,?>)((List<?>)obj.get("choices")).getFirst();
            field((Map<?,?>)choice.get("message"),"content");
            long count=obj.get("usage") instanceof Map<?,?> usage&&usage.get("total_tokens") instanceof java.math.BigDecimal n?n.longValueExact():-1;
            return new Result(response,count,expiry);
        }
    }
    static synchronized void log(String u,String provider,String name,String state,long count,long start)throws Exception{
        String line="{\"time\":"+start+",\"provider\":"+quote(provider)+",\"model\":"+quote(name)+",\"status\":"+quote(state)+",\"ms\":"+(now()-start)+",\"tokens\":"+(count<0?"null":count)+"}";
        Path path=root.resolve(u+".jsonl");
        if(Files.exists(path)&&Files.size(path)>1000000)Files.move(path,root.resolve(u+".prev"),StandardCopyOption.REPLACE_EXISTING);
        Files.writeString(path,line+"\n",StandardOpenOption.CREATE,StandardOpenOption.APPEND);
    }
    static synchronized String recent(String u)throws IOException{
        Path path=root.resolve(u+".jsonl");
        List<String> lines=Files.exists(path)?Files.readAllLines(path):List.of();
        return "["+String.join(",",lines.subList(Math.max(0,lines.size()-100),lines.size()).reversed())+"]";
    }
    static final Map<String,ArrayDeque<Long>> loops=new LinkedHashMap<>();
    static synchronized boolean loop(String key){
        long cutoff=now()-30000;
        loops.values().removeIf(q->q.getLast()<cutoff);
        if(loops.size()>=4096&&!loops.containsKey(key))return true;
        var q=loops.computeIfAbsent(key,k->new ArrayDeque<>());
        while(!q.isEmpty()&&q.peek()<cutoff)q.remove();
        if(q.size()>=4)return true;
        q.add(now());return false;
    }
    // Narrow intent equivalence only. Never use this key for generative responses.
    static String concepts(String txt){
        var words=new ArrayList<String>();
        for(String w:txt.toLowerCase(Locale.ROOT).split("[^a-z0-9]+")){
            words.add(switch(w){
                case "reimbursement","reimburse"->"refund";
                case "signin","logon"->"login";
                case "crashes","crashed"->"crash";
                case "invoices"->"invoice";
                case "payments"->"payment";
                default->w;
            });
        }
        Collections.sort(words);
        return String.join(" ",words);
    }
    static String compact(String txt){
        if(txt.contains("\n")||txt.contains("\t")||txt.contains("''")||txt.contains("\"")||txt.contains("'")||txt.contains("`"))return txt;
        return txt.replaceFirst("(?i)^\\s*(?:could you please |would you please |please |can you please )","")
            .replaceAll(" {2,}"," ").strip();
    }
    static void chat(HttpExchange x,String u,String raw,Map<?,?> m)throws Exception{
        var h=x.getRequestHeaders();
        String name=field(m,"model"),provider=h.getFirst("X-TW-Provider");
        if(provider==null)provider=name.equals("ticket-v1")?"builtin":"ollama";
        if(!Set.of("builtin","ollama","studio","auto").contains(provider)||!name.matches("[a-zA-Z0-9._:/-]{1,128}")||Boolean.TRUE.equals(m.get("stream")))throw new IllegalArgumentException();
        var messages=(List<?>)m.get("messages");
        String txt=field((Map<?,?>)messages.getLast(),"content");
        if(provider.equals("builtin")&&(!name.equals("ticket-v1")||messages.size()!=1||!"user".equals(((Map<?,?>)messages.getFirst()).get("role"))))throw new IllegalArgumentException();

        boolean auto="auto".equals(provider);
        if(auto){
            if(m.size()>3||!Set.of("stream","model","messages").containsAll(m.keySet()))throw new IllegalArgumentException();
            provider=txt.startsWith("/sum ")?"java":txt.startsWith("/ticket ")?"builtin":
                txt.length()<300&&System.getenv("TW_SMALL_MODEL")!=null?"small":
                "studio".equals(h.getFirst("X-TW-Local"))?"studio":"ollama";
            if(provider.equals("small")){
                name=System.getenv("TW_SMALL_MODEL");
                provider="studio".equals(h.getFirst("X-TW-Local"))?"studio":"ollama";
            }
            if(provider.equals("java"))name="sum-v1";
            if(provider.equals("builtin")){name="ticket-v1";txt=txt.substring(8);}
        }
        boolean simple=messages.size()==1&&((Map<?,?>)messages.getFirst()).size()==2&&
            "user".equals(((Map<?,?>)messages.getFirst()).get("role"))&&Set.of("stream","model","messages").containsAll(m.keySet());
        if(auto&&!simple)throw new IllegalArgumentException();
        boolean semantic="intent".equals(h.getFirst("X-TW-Cache"));
        if(semantic&&(!provider.equals("builtin")||!simple))throw new IllegalArgumentException();
        if(semantic)txt=concepts(txt);
        String original=txt;
        if(simple&&!provider.equals("java")&&"on".equals(h.getFirst("X-TW-Compress"))){
            String candidate=compact(txt);
            if(!candidate.isBlank())txt=candidate;
        }
        if(auto||semantic||!original.equals(txt)){
            raw="{\"model\":"+quote(name)+",\"stream\":false,\"messages\":[{\"role\":\"user\",\"content\":"+quote(txt)+"}]}";
        }
        x.getResponseHeaders().set("X-TW-Route",provider+"/"+name);
        x.getResponseHeaders().set("X-TW-Characters-Removed",""+(original.length()-txt.length()));
        String agent=h.getFirst("X-TW-Agent");
        if(agent!=null&&!agent.matches("[A-Za-z0-9_-]{1,64}"))throw new IllegalArgumentException();
        long start=now();
        String k=u+":"+hash(semantic+"|"+provider+"\n"+raw);
        if(agent!=null&&loop(u+":"+agent+":"+k)){
            log(u,provider,name,"loop",0,start);
            fail(x,429,"Repeated agent request stopped. Wait 30 seconds or change the task.");return;
        }
        boolean refresh="refresh".equals(h.getFirst("X-TW-Cache"));
        boolean reuse=(semantic||refresh||"exact".equals(h.getFirst("X-TW-Cache")))&&!m.containsKey("tools")&&!m.containsKey("functions");
        Result result=null;
        synchronized(cache){
            cache.values().removeIf(v->v.expires<=now());
            if(reuse&&!refresh)result=cache.get(k);
        }
        boolean hit=result!=null;
        if(!hit){
            try{result=infer(provider,name,raw,txt);}
            catch(IllegalArgumentException ex){if(provider.equals("java"))throw ex;fail(x,502,"Invalid provider response.");return;}
            catch(Exception ex){log(u,provider,name,"failed",-1,start);fail(x,502,"Local provider unavailable or invalid reply. Check the server, loaded model and non-streaming support.");return;}
            if(reuse)synchronized(cache){
                if(cache.size()>=64)cache.remove(cache.keySet().iterator().next());
                cache.put(k,result);
            }
        }
        String status=hit?"hit":reuse?"miss":"bypass";
        log(u,provider,name,status,hit?0:result.tokens,start);
        x.getResponseHeaders().set("X-TW-Cache",status);
        x.getResponseHeaders().set("X-TW-Tokens",hit?"0":result.tokens<0?"unknown":""+result.tokens);
        reply(x,200,result.body);
    }
    static void serve(HttpExchange x)throws IOException{
        try(x){
            String path=x.getRequestURI().getPath();
            if(path.equals("/"))path="/index.html";
            var h=x.getRequestHeaders();
            x.getResponseHeaders().set("X-Frame-Options","DENY");
            x.getResponseHeaders().set("X-Content-Type-Options","nosniff");
            if(!"127.0.0.1:8787".equals(h.getFirst("Host"))){fail(x,403,"Local access only.");return;}
            if(files.containsKey(path)&&x.getRequestMethod().equals("GET")){
                send(x,200,files.get(path),Files.readString(Path.of("dist"+path)));return;
            }
            boolean ui=origin.equals(h.getFirst("Origin"))&&"local".equals(h.getFirst("X-TokenWise"));
            if(!x.getRequestMethod().equals("POST")||(!ui&&(!path.equals("/v1/chat/completions")||h.containsKey("Origin")))){
                fail(x,403,"Local access only.");return;
            }
            byte[] data=x.getRequestBody().readNBytes(65537);
            if(data.length>65536){fail(x,413,"64 KiB maximum.");return;}
            String raw=new String(data,StandardCharsets.UTF_8);
            try{
                if(ui&&path.equals("/sum")){reply(x,200,quote(calculate(raw)));return;}
                var m=new Json(raw).object();
                sessions.values().removeIf(v->v.until<=now());
                if(ui&&(path.equals("/login")||path.equals("/register"))){login(x,m,path.equals("/register"));return;}
                String id=cookie(h);Session session=sessions.get(id);
                String u=ui?(session==null?null:session.user):authenticate(h.getFirst("Authorization"));
                if(u==null){fail(x,401,"Sign in or supply a valid TokenWise key.");return;}
                switch(path){
                    case "/v1/chat/completions"->chat(x,u,raw,m);
                    case "/logout"->{sessions.remove(id);reply(x,200,"{}");}
                    case "/key"->{String secret="tw_"+u+"."+token();key(u,secret);reply(x,200,quote(secret));}
                    case "/revoke"->{key(u,null);reply(x,200,"{}");}
                    case "/flush"->{synchronized(cache){cache.keySet().removeIf(k->k.startsWith(u+":"));}reply(x,200,"{}");}
                    case "/account"->reply(x,200,"{\"user\":"+quote(u)+",\"active\":"+Files.exists(root.resolve(u+".key"))+",\"history\":"+recent(u)+"}");
                    default->fail(x,404,"Unknown endpoint.");
                }
            }catch(RuntimeException e){fail(x,400,"Check JSON, provider, model and messages. Streaming is unavailable.");}
            catch(Exception e){fail(x,500,"Local operation failed. Check data directory permissions.");}
        }
    }
    public static void main(String[] args) throws Exception {
        if(args.length>0&&args[0].equals("test")){
            if(!calculate("100,200,300").equals("Total INR 600 • 3 items")||!calculate("0").contains("INR 0 "))throw new AssertionError();
            for(String invalid:List.of("-1","2,","1.1","a"))try{calculate(invalid);throw new AssertionError();}catch(IllegalArgumentException expected){}
            System.out.println("6 checks passed");return;
        }
        prepare();
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",8787),16);
        server.createContext("/",TokenWise::serve);
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.start();
        System.out.println(origin);
    }
    static void prepare()throws IOException{
        Files.createDirectories(root);
        if(Files.getFileStore(root).supportsFileAttributeView("posix") && System.getenv("TW_HOME")==null)
            Files.setPosixFilePermissions(root,java.nio.file.attribute.PosixFilePermissions.fromString("rwx------"));
    }
}
