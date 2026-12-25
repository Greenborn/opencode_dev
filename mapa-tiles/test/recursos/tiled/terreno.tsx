<?xml version="1.0" encoding="UTF-8"?>
<tileset name="terreno" tilewidth="16" tileheight="16" tilecount="8" columns="4" margin="1" spacing="2">
 <image source="../img/terreno.png" width="74" height="38"/>
 <tile id="0" type="suelo">
  <properties>
   <property name="solido" type="bool" value="true"/>
   <property name="costo" type="int" value="3"/>
  </properties>
 </tile>
 <tile id="4">
  <animation>
   <frame tileid="4" duration="200"/>
   <frame tileid="5" duration="250"/>
  </animation>
 </tile>
</tileset>
