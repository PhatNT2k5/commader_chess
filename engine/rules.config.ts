export const rules = {
 K:['Tư lệnh',11,1,false,100,'g1'],
 I:['Bộ binh',1,1,false,10,'c5 k5'],
 E:['Công binh',1,1,false,10,'d5 j5'],
 D:['Dân quân',1,1,true,10,'g5'],
 T:['Xe tăng',2,2,false,20,'f4 h4'],
 P:['Pháo binh',3,3,true,30,'d3 j3'],
 A:['Cao xạ',1,1,false,10,'e4 i4'],
 R:['Tên lửa',2,2,true,20,'g3'],
 F:['Máy bay',4,4,true,40,'e2 i2'],
 S:['Tàu chiến',4,4,true,80,'b2 c4'],
 H:['Sở chỉ huy',0,0,false,10,'f2 h2']
} as const
export type Kind=keyof typeof rules
export const cargo:Partial<Record<Kind,string>>={S:'KIDTF',F:'KIDT',T:'KID',E:'PAR',H:'K'}
export const config={fords:[5,7],protectedFrom:'IDAR',heavy:'PAR',quiet:100,repetitions:3,
 objectives:['SS','FF','IITTPP'],singleZoneHitsTarget:true,allowNested:false,diagonalFord:false,
 safeAfterEachDeployment:true,shipInlandRange:3,escortRows:[5,6]}

