# Ricostruisce in PDF le due buste paga delle immagini (stesse posizioni, dati inventati o oscurati).
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
W,H=A4
def doc(nome, k, voci_fn):
    c=canvas.Canvas(nome,pagesize=A4)
    def t(px,py,s,size=8,right=False,center=False):
        c.setFont("Helvetica",size); x=px*k; y=H-py*k
        (c.drawRightString if right else c.drawCentredString if center else c.drawString)(x,y,s)
    voci_fn(t); c.save()

def busta1(t):  # immagine 1, 1240x1754 px
    t(590,112,"MESE DI RETRIBUZIONE",5); t(922,136,"DICEMBRE 2024",8,right=True)
    t(66,300,"ASSUNZIONE",5); t(72,322,"10/06/2024",8); t(542,322,"Cooperative sociali orario",8)
    t(664,541,"RETRIBUZIONE ORARIA",5); t(798,563,"10,26915",8,right=True); t(368,563,"180,00",8,right=True)
    t(66,591,"VOCE",6); t(112,591,"DESCRIZIONE",6); t(560,585,"Unita' di",5); t(565,597,"misura",5)
    t(635,591,"Quantita'",6); t(740,591,"Base",6); t(842,591,"TRATTENUTE",6); t(985,591,"COMPETENZE",6)
    for x,l in ((1118,"C"),(1140,"I"),(1162,"N")): t(x,586,l,6,center=True)
    rows=[("0","Retribuzione ordinaria","ORE","165,000","10,26915",None,"1.694,41","CIN",None),
          ("10","Straordinario diurno (15%)","ORE","15,000","11,80952",None,"177,14","CIN",None),
          ("20","Lavoro festivo (15%)","ORE","12,000","1,54037",None,"18,48","CIN",None),
          ("230","Festivita'","ORE","18,330","10,26915",None,"188,23","CIN",None),
          ("250","13.ma mensilita'","RATEI","1,000",None,None,"141,20","CIN",None),
          ("256","TRATT. SIND. CISL FP REGGIO CALABRIA 0,80%",None,None,None,"13,56",None,"N",None),
          ("821","Addiz.Comunale aggiunt.Dovuta",None,"0,800",None,None,"196,25","","2024"),
          ("823","Addizionale Regionale Dovuta",None,"1,730",None,None,"455,70","","2024"),
          ("932","Trattamento integrativo DL 3/2020: importo dovuto",None,None,None,None,"529,32","","2024"),
          ("933","Trattamento integrativo DL 3/2020: rata",None,None,None,"66,13",None,"N","2024")]
    for i,(cod,d,u,q,b,tr,co,fl,yy) in enumerate(rows):
        y=622+i*23; t(70,y,cod,8); t(108,y,d,8)
        if u: t(542,y,u,8)
        if yy: t(535,y,yy,8,right=True)
        if q: t(700,y,q,8,right=True)
        if b: t(808,y,b,8,right=True)
        if tr: t(950,y,tr,8,right=True)
        if co: t(1096,y,co,8,right=True)
        for x,l in ((1118,"C"),(1140,"I"),(1162,"N")):
            if l in fl: t(x,y,"*",8,center=True)
    t(66,1226,"IMPONIBILE CONTRIBUTIVO",4); t(190,1249,"2.219,46",8,right=True)
    t(320,1226,"RETRIBUZIONE UTILE TFR",4); t(470,1249,"2.023,84",8,right=True)
    t(458,1226,"CONTRIB.AGG.TFR",4); t(575,1249,"7,77",8,right=True)
    t(66,425,"FERIE (ORE)",5); t(430,425,"PERMESSI RIDUZIONE ORARIO (ORE)",5); t(805,425,"PERMESSI EX FESTIVITA' (ORE)",5)
    for gx in (64,432,806):
        t(gx,449,"RES. ANNI PREC.",4); t(gx+98,449,"MATURATI",4); t(gx+175,449,"GODUTI",4); t(gx+255,449,"RESIDUI TOTALI",4)
    for gx,(p_,m,g,r) in zip((64,432,806),(("24,00","13,33","8,00","29,33"),("4,00","2,67","0,00","6,67"),("","2,67","8,00","5,33-"))):
        if p_: t(gx+80,472,p_,8,right=True)
        t(gx+160,472,m,8,right=True); t(gx+240,472,g,8,right=True); t(gx+340,472,r,8,right=True)
    t(1000,1226,"TOTALE SPETTANTE",5); t(1170,1249,"2.139,77",8,right=True)
    t(66,1273,"DESCRIZIONE CONTRIBUTO",5); t(1057,1273,"TOTALE CONTRIBUTI",5); t(1165,1343,"91,83",8,right=True)
    for i,(d,a,imp,v) in enumerate([("INPS","9,190","2.219,00","203,93"),("INPS CONTR.CIGS L.234/2021","0,300","2.219,00","6,66"),
                                    ("INPS ESONERO IVS","6,000","2.078,00","124,68-"),("FONDO INTEGR. SALARIALE - FIS","0,267","2.219,00","5,92")]):
        y=1300+i*23; t(64,y,d,8); t(328,y,a,8,right=True); t(437,y,imp,8,right=True); t(548,y,v,8,right=True)
    t(84,1414,"IMPONIBILE FISCALE",5); t(215,1436,"2.127,63",8,right=True); t(222,1414,"IRPEF LORDA",5)
    t(360,1414,"DETR. LAV.DIPENDENTE",5); t(480,1436,"180,63",8,right=True)
    t(84,1460,"IRPEF NETTA",5); t(1054,1460,"IRPEF + IMP. SOST.",5)
    t(84,1506,"IMPONIBILE FISCALE",5); t(210,1527,"26.341,21",8,right=True); t(222,1506,"IRPEF LORDA",5); t(345,1527,"6.058,48",8,right=True)
    t(360,1506,"DETR.LAV.DIPENDENTE",5); t(480,1527,"2.126,73",8,right=True)
    t(84,1552,"IRPEF NETTA",5); t(208,1570,"3.931,75",8,right=True); t(222,1552,"IRPEF TRATTENUTA",5); t(342,1570,"3.676,18",8,right=True)
    t(360,1552,"IRPEF CONGUAGLIO",5); t(478,1570,"255,57",8,right=True)
    t(1054,1550,"CONG.IRPEF+IMP.SOST.",4); t(1170,1577,"255,57",8,right=True)
    t(420,1644,"TOTALE COMPETENZE",5); t(550,1665,"2.219,46",8,right=True)
    t(565,1644,"TOTALE TRATTENUTE",5); t(700,1665,"427,09",8,right=True)
    t(715,1644,"ARR. PRECEDENTE",5); t(820,1665,"0,34",8,right=True)
    t(840,1644,"ARR. ATTUALE",5); t(975,1665,"0,71-",8,right=True)
    t(983,1644,"NETTO IN BUSTA",5); t(1165,1665,"1.792,00",8,right=True)

def busta2(t):  # immagine 2, 791x1024 px
    t(395,63,"MESE DI RETRIBUZIONE",4); t(700,77,"NOVEMBRE 2025",7,right=True)
    # riquadro ferie e permessi (ore), come nell'immagine
    t(150,236,"FERIE (ORE)",4); t(360,236,"PERMESSI RIDUZIONE ORARIO (ORE)",4); t(570,236,"PERMESSI EX FESTIVITA' (ORE)",4)
    for gx in (75,287,505):
        t(gx,249,"RES. ANNI PREC.",3); t(gx+55,249,"MATURATI",3); t(gx+110,249,"GODUTI",3); t(gx+153,249,"RESIDUI TOTALI",3)
    for gx,(m,g,r) in zip((75,287,505),(("14,67","32,00","17,33-"),("3,33","4,00","0,67-"),("2,67","4,00","1,33-"))):
        t(gx+90,262,m,6,right=True); t(gx+145,262,g,6,right=True); t(gx+205,262,r,6,right=True)
    t(230,710,"RETRIBUZIONE UTILE TFR",3); t(300,727,"1.759,38",7,right=True)
    t(310,710,"CONTRIB.AGG.TFR",3); t(345,727,"9,14",7,right=True)
    t(93,427,"VOCE",5); t(120,427,"DESCRIZIONE",5); t(350,423,"Unita' di",4); t(352,431,"misura",4)
    t(405,427,"Quantita'",5); t(470,427,"Base",5); t(548,427,"TRATTENUTE",5); t(610,427,"COMPETENZE",5)
    for x,l in ((685,"C"),(697,"I"),(709,"N")): t(x,424,l,5,center=True)
    rows=[("0","Retribuzioneordinaria","GIOR","23,000","67,66808","1.556,37","CIN"),
          ("200","Ferie godute","NI","32,000",None,None,""),
          ("210","Permessi riduz. orario goduti","ORE","4,000",None,None,""),
          ("221","Permessi ex-festivita' goduti","ORE","4,000",None,None,""),
          ("230","Festivita'","GIOR","1,000","67,66808","67,67","CIN"),
          ("232","Festivita' in domenica","GIOR","1,000","67,66808","67,67","CIN"),
          ("240","Carenza malattia","GIOR","2,000","67,66808","135,34","CIN"),
          ("978","Credito art.1 DL 66/2014",None,None,None,"80,00","N")]
    for i,(cod,d,u,q,b,co,fl) in enumerate(rows):
        y=441+i*11; t(95,y,cod,7); t(98+22,y,d,7)
        if u: t(350,y,u,7)
        if q: t(440,y,q,7,right=True)
        if b: t(505,y,b,7,right=True)
        if co: t(670,y,co,7,right=True)
        for x,l in ((685,"C"),(697,"I"),(709,"N")):
            if l in fl: t(x,y,"*",7,center=True)
    t(75,598,"Causale presenze/assenze",5)
    for j in range(8): t(205+j*18,616,"8,00",4); t(205+j*18,664,"8,00",4)
    t(75,710,"IMPONIBILE CONTRIBUTIVO",3); t(120,727,"1.827,05",7,right=True)
    t(690,710,"TOTALE SPETTANTE",4); t(715,727,"1.907,05",7,right=True)
    t(75,740,"DESCRIZIONE CONTRIBUTO",4); t(650,740,"TOTALE CONTRIBUTI",4)
    t(75,755,"INPS",7); t(215,755,"9,190",7,right=True); t(275,755,"1.827,00",7,right=True); t(340,755,"167,90",7,right=True)
    t(75,767,"CONTRIBUTO ENTE BILATERALE",7); t(340,767,"2,00",7,right=True); t(715,782,"169,90",7,right=True)
    t(108,828,"IMPONIBILE FISCALE",4); t(170,842,"1.659,15",7,right=True); t(205,828,"IRPEF LORDA",4); t(260,842,"397,97",7,right=True)
    t(108,855,"IRPEF NETTA",4); t(145,868,"290,51",7,right=True); t(650,855,"IRPEF + IMP. SOST.",4); t(715,868,"290,51",7,right=True)
    t(108,888,"IMPONIBILE FISCALE",4); t(170,900,"1.659,15",7,right=True); t(108,912,"IRPEF NETTA",4); t(650,910,"CONG.IRPEF+IMP.SOST.",3)
    t(280,968,"TOTALE COMPETENZE",4); t(345,980,"1.907,05",7,right=True)
    t(365,968,"TOTALE TRATTENUTE",4); t(440,980,"460,41",7,right=True)
    t(450,968,"ARR. PRECEDENTE",4); t(530,968,"ARR. ATTUALE",4); t(600,980,"0,36",7,right=True)
    t(650,968,"NETTO IN BUSTA",4); t(715,980,"1.447,00",7,right=True)
doc("/tmp/busta-dic2024.pdf",595/1240,busta1)
doc("/tmp/busta-nov2025.pdf",595/791,busta2)
