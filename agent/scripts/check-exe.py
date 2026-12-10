# 만든 exe 점검: 섹션·재배치·리소스(NODE_SEA_BLOB·아이콘·버전)·서명
import sys, pefile, hashlib
exe, blob = sys.argv[1], sys.argv[2]
pe = pefile.PE(exe)
warn = pe.get_warnings()
print('warnings:', warn[:5])
print('subsystem:', pe.OPTIONAL_HEADER.Subsystem, 'sections:', [s.Name.rstrip(b'\0').decode() for s in pe.sections])
sec = pe.OPTIONAL_HEADER.DATA_DIRECTORY[pefile.DIRECTORY_ENTRY['IMAGE_DIRECTORY_ENTRY_SECURITY']]
print('cert size:', sec.Size)
relocs = getattr(pe, 'DIRECTORY_ENTRY_BASERELOC', [])
print('reloc blocks:', len(relocs))
want = open(blob, 'rb').read()
found = False
names = []
for t in pe.DIRECTORY_ENTRY_RESOURCE.entries:
    tname = str(t.name) if t.name else pefile.RESOURCE_TYPE.get(t.id, t.id)
    for e in t.directory.entries:
        ename = str(e.name) if e.name else e.id
        names.append(f'{tname}/{ename}')
        if ename == 'NODE_SEA_BLOB':
            d = e.directory.entries[0].data.struct
            data = pe.get_data(d.OffsetToData, d.Size)
            found = data == want
print('resources:', names[:12])
print('SEA blob matches:', found)
for fi in getattr(pe, 'FileInfo', []):
    for e in fi:
        if hasattr(e, 'StringTable'):
            for st in e.StringTable:
                print('version:', {k.decode(): v.decode() for k, v in st.entries.items() if k in (b'ProductName', b'FileDescription', b'FileVersion')})
print('fuse flipped:', b'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2:1' in open(exe, 'rb').read())
