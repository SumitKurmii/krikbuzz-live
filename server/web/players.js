// Historic database games without a roster tag intentionally retain fictional names.
const fictional={
    India:['Aarav Mehta','Kabir Sethi','Vihaan Rao','Adil Khan','Rohan Nair','Yash Pal','Arjun Suri','Nikhil Das','Ishaan Lal','Dev Kapoor','Neel Shah'],
    Australia:['Eli Turner','Noah Reid','Jack Fraser','Sam Murray','Luke Webb','Finn Clark','Harry Stone','Tom Blair','Owen Hill','Ben Ford','Alex Hayes']
};
export const rosters={
    't10-2025':{
        India:['Abhishek Sharma','Shubman Gill','Suryakumar Yadav','Tilak Varma','Axar Patel','Shivam Dube','Washington Sundar','Jitesh Sharma','Arshdeep Singh','Varun Chakaravarthy','Jasprit Bumrah'],
        Australia:['Mitch Marsh','Matt Short','Josh Inglis','Tim David','Josh Philippe','Marcus Stoinis','Glenn Maxwell','Ben Dwarshuis','Xavier Bartlett','Nathan Ellis','Adam Zampa']
    },
    'odi-2011':{
        India:['Virender Sehwag','Sachin Tendulkar','Gautam Gambhir','Virat Kohli','MS Dhoni','Yuvraj Singh','Suresh Raina','Harbhajan Singh','Zaheer Khan','Munaf Patel','S Sreesanth'],
        'Sri Lanka':['Upul Tharanga','Tillakaratne Dilshan','Kumar Sangakkara','Mahela Jayawardene','Thilan Samaraweera','Chamara Kapugedera','Thisara Perera','Nuwan Kulasekara','Lasith Malinga','Suraj Randiv','Muttiah Muralitharan']
    }
};
export const names=(text,roster)=>text?.replace(/\b(India|Australia|Sri Lanka) #(\d+)\b/g,(id,team,i)=>(rosters[roster]??fictional)[team]?.[i-1]??id);
