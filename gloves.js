// Build a small 3D glove in horizontal elliptical sections and project the
// back, edge and palm textures onto it. Cache the angles at pixel-art scale.
// Roll is measured about the line from wrist to knuckles, independent of
// the tilt of the forearm on screen. 0 = back, 90 = edge, 180 = palm.
class Glove {
  constructor(back,side,palm){
    this.width=184
    this.height=208
    this.views=[back,side,palm].map(region=>this.texture(...region))
    this.frames=new Map()
  }
  texture(image,sx,sy,sw,sh,width){
    const w=this.width,h=this.height
    const atlas=document.createElement('canvas')
    atlas.width=w;atlas.height=h
    const ctx=atlas.getContext('2d')
    ctx.drawImage(image,sx,sy,sw,sh,(w-width)/2,0,width,h)
    const data=ctx.getImageData(0,0,w,h).data
    const rows=[]
    for(let y=0;y<h;y++){
      let left=0,right=w-1
      while(left<w&&data[4*(w*y+left)+3]<125)left++
      while(right>=0&&data[4*(w*y+right)+3]<125)right--
      rows.push({center:(right+left)*.5,radius:Math.max(0,(right-left)*.5)})
    }
    return {atlas,rows,data}
  }
  frame(deg){
    const step=Math.min(36,Math.max(0,Math.round(deg/5)))
    if(step%18===0)return this.views[step/18].atlas
    if(this.frames.has(step))return this.frames.get(step)
    const w=this.width,h=this.height,raster=document.createElement('canvas')
    raster.width=w;raster.height=h
    const ctx=raster.getContext('2d')
    const result=ctx.createImageData(w,h),pixels=result.data
    const theta=step*Math.PI/36,co=Math.cos(theta),si=Math.sin(theta)
    const [back,side,palm]=this.views
    const front=co<0?palm:back
    for(let y=0;y<h;y++){
      const row=front.rows[y],edge=side.rows[y]
      const a=row.radius*co,b=edge.radius*si
      const radius=Math.hypot(a,b)
      if(radius<1)continue
      const cx=w/2+(row.center-w/2)*co*co+(edge.center-w/2)*si*si
      // Intersect parallel view rays with the rotated elliptical contour.
      for(let x=Math.ceil(cx-radius);x<=cx+radius;x++){
        const u=(x-cx)/radius,v=Math.sqrt(Math.max(0,1-u*u))
        const X=(a*u+b*v)/radius,Z=(a*v-b*u)/radius
        const tz=Z>=0?back:palm,r=tz.rows[y]
        const f=4*(y*w+Math.round(r.center+Math.sign(Z)*X*r.radius))
        const g=4*(y*w+Math.round(edge.center-Z*edge.radius))
        const l=(co*Z)**2,k=(si*X)**2
        const weight=k/(k+l+.000001)
        const dst=4*(w*y+x)
        for(let j=0;j<3;j++)pixels[dst+j]=tz.data[f+j]*(1-weight)+side.data[g+j]*weight
        pixels[dst+3]=255
      }
    }
    ctx.putImageData(result,0,0)
    this.frames.set(step,raster)
    return raster
  }
  draw(c,roll,height){
    const width=height*this.width/this.height
    c.drawImage(this.frame(roll),-width*.5,-height*.375,width,height)
  }
}
function gloveModels(original,blue,red){
  return {
    blue:new Glove([original,75,9,963,1220,164],[blue,803,10,346,772,121],[blue,1347,8,556,774,164]),
    red:new Glove([red,1359,62,564,662,174],[red,798,62,392,662,133],[red,67,68,556,656,174])
  }
}
