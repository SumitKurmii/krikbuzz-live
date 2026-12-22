import express from "express";
import http from "node:http"
import WebSocket ,{ WebSocketServer } from "ws";
import "dotenv/config"

const app=express();
const server=http.createServer(app);
const PORT =process.env.PORT||7001;
app.use(express.json());

app.get("/api/health",(req,res)=>{
    res.status(200).json({
        "status":"ok"
    })
})
const wss=new WebSocketServer({
    server,
    path:"/ws"
});

wss.on("connection",(socket)=>{
    
    console.log("New client connected");
    socket.send("Welcome to Krikbuzz Live");
    socket.on("message",(message)=>{
       broadcast({
        type:"chat", 
        text:message.toString()
       })
    })
    socket.on("close",()=>{
        console.log("Client disconnected");
    })
    socket.on("error",(error)=>{
        console.log(error.message);
    })
})

function broadcast(data){
    const message =JSON.stringify(data);
    for(const client of wss.clients){
        if(client.readyState===WebSocket.OPEN){
            client.send(message);
        }
    }
}
let seq=0
setInterval(()=>{
  seq++
  broadcast({
        "type":"ball",
        "matchId":"demo",
        "seq":seq
    })
    }
    ,2500)
server.listen(PORT,()=>{
    console.log(`ServerRunning at http://localhost:${PORT}`)
})
