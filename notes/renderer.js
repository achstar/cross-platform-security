class NotesApp {
    constructor() {
        this.notes = this.loadNotes();
        this.currentNoteId = null;
        this.autoSaveTimeout = null;
        this.initializeElements();
        this.attachEventListeners();
        this.renderNotesList();
        
        if (this.notes.length > 0) {
            this.selectNote(this.notes[0].id);
        }
    }

    initializeElements() {
        this.notesList = document.getElementById('notesList');
        this.noteTitle = document.getElementById('noteTitle');
        this.noteContent = document.getElementById('noteContent');
        this.searchBox = document.getElementById('searchBox');
        this.newNoteBtn = document.getElementById('newNoteBtn');
        this.deleteBtn = document.getElementById('deleteBtn');
        this.exportBtn = document.getElementById('exportBtn');
        this.lastSaved = document.getElementById('lastSaved');
    }

    attachEventListeners() {
        this.newNoteBtn.addEventListener('click', () => this.createNewNote());
        this.deleteBtn.addEventListener('click', () => this.deleteCurrentNote());
        this.exportBtn.addEventListener('click', () => this.exportCurrentNote());
        this.searchBox.addEventListener('input', (e) => this.searchNotes(e.target.value));
        this.noteTitle.addEventListener('input', () => this.scheduleAutoSave());
        this.noteContent.addEventListener('input', () => {
            this.scheduleAutoSave();
        });
    }

    loadNotes() {
        console.log('loading notes');
        const stored = localStorage.getItem('notes');
        console.log('stored data:', stored);

        if (stored) {
            try {
                const notes = JSON.parse(stored);
                console.log('loaded notes:', notes);
                return notes;
            } catch (e) {
                console.error('Error loading notes:', e);
                return [];
            }
        }

        // create default note
        console.log('No stored notes, creating default');
        return [{
            id: this.generateId(),
            title: 'Welcome to Notes',
            content: 'This is your first note. Start typing to create more notes!\n\n- Use the "New Note" button to create a new note.\n- Use the search box to find notes quickly.\n- Your notes are saved automatically.',
        }];
    }

    saveNotes() {
        try {
            const data = JSON.stringify(this.notes);
            console.log('saving notes:', data);
            localStorage.setItem('notes', data);
            console.log('saved notes');
            this.lastSaved.textContent = `Saved at ${new Date().toLocaleTimeString()}`;
            return true;
        } catch (e) {
            console.error('Error saving notes:', e);
            this.lastSaved.textContent = 'Error saving';
            return false;
        }
    }

    generateId() {
        return 'note_' + Date.now();
    }

    createNewNote() {
        const newNote = {
            id: this.generateId(),
            title: 'Untitled Note',
            content: ''
        };
        
        this.notes.unshift(newNote);
        this.saveNotes();
        this.renderNotesList();
        this.selectNote(newNote.id);
    }

    selectNote(noteId) {
        const note = this.notes.find(n => n.id === noteId);
        if (!note) return;

        this.currentNoteId = noteId;
        this.noteTitle.value = note.title;
        this.noteContent.value = note.content;
        this.renderNotesList();
    }

    scheduleAutoSave() {
        if (this.autoSaveTimeout) {
            clearTimeout(this.autoSaveTimeout);
        }
        
        this.lastSaved.textContent = 'Saving...';
        
        this.autoSaveTimeout = setTimeout(() => {
            this.saveCurrentNote();
        }, 1000);
    }

    saveCurrentNote() {
        if (!this.currentNoteId) return;

        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (!note) return;

        note.title = this.noteTitle.value || 'Untitled Note';
        note.content = this.noteContent.value;

        this.saveNotes();
        this.renderNotesList();
    }

    deleteCurrentNote() {
        if (!this.currentNoteId) return;

        if (!confirm('Are you sure you want to delete this note?')) {
            return;
        }

        this.notes = this.notes.filter(n => n.id !== this.currentNoteId);
        this.saveNotes();
        this.renderNotesList();

        if (this.notes.length > 0) {
            this.selectNote(this.notes[0].id);
        } else {
            this.currentNoteId = null;
            this.noteTitle.value = '';
            this.noteContent.value = '';
            this.updateWordCount();
        }
    }

    exportCurrentNote() {
        if (!this.currentNoteId) return;
        console.log('Exporting note:', this.currentNoteId);

        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (!note) return;

        // create text file for download
        const content = `${note.title}\n${'='.repeat(note.title.length)}\n\n${note.content}\n`;
        
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.sanitizeFilename(note.title)}.txt`;
        a.click();
        URL.revokeObjectURL(url);
    }

    sanitizeFilename(filename) {
        return filename.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    }

    searchNotes(query) {
        this.renderNotesList(query.toLowerCase());
    }

    renderNotesList(searchQuery = '') {
        const filteredNotes = searchQuery 
            ? this.notes.filter(note => 
                note.title.toLowerCase().includes(searchQuery) || 
                note.content.toLowerCase().includes(searchQuery)
              )
            : this.notes;

        if (filteredNotes.length === 0) {
            this.notesList.innerHTML = '<div style="padding: 20px; text-align: center; color: white;">No notes found</div>';
            return;
        }

        this.notesList.innerHTML = filteredNotes.map(note => {
            const preview = note.content.substring(0, 50).replace(/\n/g, ' ');
            const isActive = note.id === this.currentNoteId;
            
            return `
                <div class="note-item ${isActive ? 'active' : ''}" data-note-id="${note.id}">
                    <div class="note-item-title">${this.escapeHtml(note.title)}</div>
                    <div class="note-item-preview">${this.escapeHtml(preview)}${note.content.length > 50 ? '...' : ''}</div>
                </div>
            `;
        }).join('');

        // attach click handlers
        this.notesList.querySelectorAll('.note-item').forEach(item => {
            item.addEventListener('click', () => {
                this.selectNote(item.dataset.noteId);
            });
        });
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// initialize the app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new NotesApp();
});